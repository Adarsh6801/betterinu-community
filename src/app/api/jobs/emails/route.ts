import { createHash, timingSafeEqual } from "node:crypto";
import { sendPendingEmails } from "@/features/emails/send";
import { emailsEnabled } from "@/features/emails/settings";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 60;

const digest = (value: string) => createHash("sha256").update(value).digest();

/** Called every few minutes by Supabase Cron: queues reminders, then sends what is waiting. */
export async function POST(request: Request) {
  const secret = process.env.JOBS_SECRET;
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!secret || !timingSafeEqual(digest(given), digest(secret))) return new Response("Unauthorized", { status: 401 });
  if (!(await emailsEnabled())) return Response.json({ skipped: "Email is turned off" });
  const { error } = await createAdminClient().rpc("queue_reminders");
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json(await sendPendingEmails(30));
}
