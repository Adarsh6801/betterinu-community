import "server-only";
import { calendarFile } from "@/lib/calendar";
import { siteUrl } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailContent, type EmailKind } from "./content";
import { createMailer, getEmailSettings, sender } from "./settings";

type Row = { id: string; user_id: string; kind: EmailKind; schedule_id: string; session_id: string; attempts: number };

/** Sends waiting emails. Failures stay queued and are tried again by the scheduled job. */
export async function sendPendingEmails(limit = 20) {
  const settings = await getEmailSettings();
  if (!settings.enabled) return { sent: 0, failed: 0 };
  const db = createAdminClient();
  const { data, error } = await db.rpc("claim_emails", { p_limit: limit });
  if (error) throw new Error(error.message);
  const rows = data as Row[];
  if (!rows.length) return { sent: 0, failed: 0 };

  const mailer = createMailer(settings);
  let sent = 0;
  let failed = 0;
  for (const row of rows) {
    try {
      const [user, schedule, registration] = await Promise.all([
        db.from("profiles").select("email, full_name, time_zone").eq("id", row.user_id).single(),
        db.from("schedules").select("id, starts_at, ends_at, sessions(title, slug)").eq("id", row.schedule_id).single(),
        db.from("registrations").select("status").eq("user_id", row.user_id).eq("schedule_id", row.schedule_id).maybeSingle(),
      ]);
      if (user.error || schedule.error) throw new Error((user.error ?? schedule.error)!.message);
      const session = schedule.data.sessions as unknown as { title: string; slug: string };
      const reminder = row.kind.startsWith("reminder") || row.kind === "schedule_changed" || row.kind === "registered";
      const stale = reminder && (registration.data?.status !== "registered" || Date.parse(schedule.data.ends_at) < Date.now());
      if (!stale && user.data.email) {
        const content = emailContent(row.kind, {
          name: user.data.full_name, title: session.title, slug: session.slug,
          scheduleId: row.schedule_id, startsAt: schedule.data.starts_at, timeZone: user.data.time_zone,
        });
        await mailer.sendMail({
          from: sender(settings),
          to: user.data.email, ...content,
          attachments: row.kind === "registered" || row.kind === "schedule_changed" ? [{
            filename: "session.ics", contentType: "text/calendar",
            content: calendarFile({
              id: row.schedule_id, title: session.title, startsAt: schedule.data.starts_at, endsAt: schedule.data.ends_at,
              url: `${siteUrl}/join/${row.schedule_id}`,
            }),
          }] : undefined,
        });
      }
      await db.from("email_outbox").update({ status: "sent", last_error: null }).eq("id", row.id);
      sent++;
    } catch (cause) {
      failed++;
      await db.from("email_outbox").update({
        status: row.attempts >= 5 ? "failed" : "pending", last_error: String(cause).slice(0, 500),
      }).eq("id", row.id);
    }
  }
  mailer.close();
  return { sent, failed };
}
