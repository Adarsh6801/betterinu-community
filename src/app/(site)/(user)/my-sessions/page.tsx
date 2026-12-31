import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Countdown } from "@/components/countdown";
import { DateTile, LocalTime } from "@/components/local-time";
import { SeatTag } from "@/components/session-card";
import { Badge, Band, Empty, Totals, typeLabel } from "@/components/ui";
import { cancelRegistration } from "@/features/registrations/actions";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Registration, Schedule, Session } from "@/lib/types";

export const metadata: Metadata = { title: "My sessions" };

type Row = Registration & { schedules: Schedule & { sessions: Session } };

export default async function MySessions({ searchParams }: { searchParams: Promise<{ registered?: string }> }) {
  const viewer = await requireUser("/my-sessions");
  const supabase = await createClient();
  const [registrations, certificates, passed] = await Promise.all([
    supabase.from("registrations").select("*, schedules!inner(*, sessions!inner(*))").eq("user_id", viewer.id),
    supabase.from("certificates").select("id, session_id").eq("user_id", viewer.id).is("revoked_at", null),
    supabase.from("submissions").select("requirement_id").eq("user_id", viewer.id).eq("status", "passed"),
  ]);
  const failed = registrations.error ?? certificates.error ?? passed.error;
  if (failed) throw new Error(failed.message);
  const rows = (registrations.data as unknown as Row[]).sort((a, b) => b.schedules.starts_at.localeCompare(a.schedules.starts_at));
  const attended = rows.filter((r) => r.status === "attended");
  const conditions = await supabase.from("requirements").select("id, session_id").in("session_id", attended.map((r) => r.session_id));
  if (conditions.error) throw new Error(conditions.error.message);
  const done = new Set(passed.data!.map((s) => s.requirement_id));

  const ended = (row: Row) => Date.parse(row.schedules.ends_at) <= Date.now();
  const started = (row: Row) => Date.parse(row.schedules.starts_at) <= Date.now() || row.join_clicked_at;
  const booked = rows.filter((r) => r.status === "registered").reverse();
  const past = rows.filter((r) => r.status !== "registered");
  const next = booked.find((row) => !ended(row));
  const others = booked.filter((row) => row !== next);

  const cancel = (row: Row) => !started(row) && (
    <ActionForm action={cancelRegistration} submit="Cancel" buttonClass="btn btn-danger" confirm="Give up your seat for this date?" className="grid gap-2">
      <input type="hidden" name="registrationId" value={row.id} />
    </ActionForm>
  );
  const calendar = (row: Row) => <a href={`/api/calendar/${row.schedule_id}`} className="btn btn-quiet">Add to calendar</a>;
  const title = (row: Row) => <Link href={`/sessions/${row.schedules.sessions.slug}`} className="hover:underline">{row.schedules.sessions.title}</Link>;

  /** What is left after attending: the certificate, or the steps towards it. */
  function outcome(row: Row) {
    const certificate = certificates.data!.find((c) => c.session_id === row.session_id);
    if (certificate) return <Link href={`/certificates/${certificate.id}`} className="btn btn-small">View certificate</Link>;
    const steps = conditions.data!.filter((c) => c.session_id === row.session_id);
    const complete = steps.filter((c) => done.has(c.id)).length;
    return (
      <div className="w-full">
        {steps.length > 0 && (
          <>
            <p className="mb-1.5 text-sm font-semibold">{complete} of {steps.length} steps done</p>
            <div aria-hidden className="mb-4 h-2 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-mark" style={{ width: `${(complete / steps.length) * 100}%` }} /></div>
          </>
        )}
        <Link href={`/complete/${row.id}`} className="btn btn-small">Steps and certificate</Link>
      </div>
    );
  }

  return (
    <>
      <Band title="My sessions" intro="Your seats, your steps and your certificates."
        aside={<Totals items={[["Upcoming", booked.filter((row) => !ended(row)).length], ["Attended", attended.length], ["Certificates", certificates.data!.length]]} />} />
      {(await searchParams).registered && <p role="status" className="notice notice-ok mb-6">You are registered. The Join button opens 10 minutes before the start.</p>}
      <section className="mb-12">
        <h2 className="mb-5 text-2xl">Upcoming</h2>
        {next && (
          <article className="grid overflow-hidden rounded-2xl border border-line bg-white lg:grid-cols-[3fr_2fr]">
            <div className="flex flex-col items-start gap-4 p-6 sm:p-8">
              <div className="flex flex-wrap items-center gap-3 text-sm font-semibold text-muted"><SeatTag status="registered" />{typeLabel(next.schedules.sessions.type)}</div>
              <h3 className="font-display text-2xl font-normal leading-tight sm:text-3xl">{title(next)}</h3>
              <p className="font-semibold"><LocalTime iso={next.schedules.starts_at} /></p>
              <div className="mt-auto flex flex-wrap items-start gap-2 pt-3">
                <Link href={`/join/${next.schedule_id}`} className="btn">Open join page</Link>{calendar(next)}{cancel(next)}
              </div>
            </div>
            <div className="flex flex-col justify-center gap-4 bg-deep p-6 text-white sm:p-8">
              <p className="text-sm text-white/75">Starts in</p>
              <Countdown to={next.schedules.starts_at} />
              <p className="border-t border-white/15 pt-4 text-sm text-white/75">The Join button opens 10 minutes before the start.</p>
            </div>
          </article>
        )}
        {others.length > 0 && (
          <ul className="mt-4 grid gap-4">
            {others.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-x-5 gap-y-4 rounded-2xl border border-line bg-white p-5">
                <DateTile iso={row.schedules.starts_at} />
                <div className="min-w-52 flex-1">
                  <h3 className="text-lg">{title(row)}</h3>
                  <p className="mt-0.5 text-sm text-muted"><LocalTime iso={row.schedules.starts_at} /></p>
                  {ended(row) && <p className="mt-1 text-sm text-muted">Finished. The organiser is confirming attendance.</p>}
                </div>
                {!ended(row) && <div className="flex flex-wrap items-start gap-2"><Link href={`/join/${row.schedule_id}`} className="btn">Open join page</Link>{calendar(row)}{cancel(row)}</div>}
              </li>
            ))}
          </ul>
        )}
        {!booked.length && <Empty>You have no upcoming sessions. <Link href="/sessions" className="link">Browse sessions</Link></Empty>}
      </section>
      {past.length > 0 && (
        <section>
          <h2 className="mb-5 text-2xl">Past</h2>
          <ul className="grid gap-4 md:grid-cols-2">
            {past.map((row) => (
              <li key={row.id} className="flex flex-col items-start gap-4 rounded-2xl border border-line bg-white p-5">
                <div className="flex w-full items-start gap-4">
                  <DateTile iso={row.schedules.starts_at} />
                  <div className="min-w-0 flex-1"><h3 className="text-lg leading-snug">{title(row)}</h3><p className="mt-0.5 text-sm text-muted"><LocalTime iso={row.schedules.starts_at} /></p></div>
                  <Badge value={row.status} />
                </div>
                <div className="mt-auto w-full">
                  {row.status === "attended" && outcome(row)}
                  {row.status === "missed" && <Link href={`/sessions/${row.schedules.sessions.slug}`} className="btn btn-quiet btn-small">See other dates</Link>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
