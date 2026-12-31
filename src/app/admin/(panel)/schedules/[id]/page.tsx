import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { LocalTime } from "@/components/local-time";
import { PersonTags } from "@/components/person-tags";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { cancelSchedule, correctAttendance, permitAgain } from "@/features/admin/actions";
import { AttendanceList } from "@/features/admin/attendance-list";
import { Back } from "@/features/admin/ui";
import { ScheduleForm } from "@/features/admin/schedule-form";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Registration, Schedule, Session } from "@/lib/types";

export const metadata: Metadata = { title: "Date" };

type Person = Registration & { profiles: { full_name: string; email: string; audience: string | null; phone: string | null; is_student: boolean } };

export default async function AdminSchedule({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ show?: string }> }) {
  await requireAdmin();
  const [{ id }, { show }] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const { data } = await supabase.from("schedules").select("*, sessions!inner(*), zoom_meetings(join_url)").eq("id", id).maybeSingle();
  if (!data) notFound();
  const schedule = data as unknown as Schedule & { sessions: Session; zoom_meetings: { join_url: string } | null };
  const [registrations, permits] = await Promise.all([
    supabase.from("registrations").select("*, profiles!registrations_user_id_fkey(full_name, email, audience, phone, is_student)").eq("schedule_id", id),
    supabase.from("attendance_permits").select("user_id").eq("session_id", schedule.session_id).is("used_by_registration", null),
  ]);
  if (registrations.error) throw new Error(registrations.error.message);
  const people = (registrations.data as unknown as Person[]).sort((a, b) => a.profiles.full_name.localeCompare(b.profiles.full_name));
  const permitted = new Set((permits.data ?? []).map((permit) => permit.user_id));
  const totals = Object.fromEntries(["registered", "attended", "missed", "cancelled"].map((s) => [s, people.filter((p) => p.status === s).length]));
  const waiting = people.filter((p) => p.status === "registered");
  const listed = people.filter((p) => (show ? p.status === show : true));
  const open = schedule.status === "scheduled";
  const started = Date.parse(schedule.starts_at) <= Date.now();

  return (
    <>
      <Back href="/admin/schedules">Schedule</Back>
      <PageHeader title={schedule.sessions.title} actions={<><Link href={`/admin/sessions/${schedule.session_id}`} className="btn btn-quiet">Open session</Link><a href={`/api/admin/schedules/${id}`} className="btn btn-quiet">Download list (CSV)</a></>}>
        <LocalTime iso={schedule.starts_at} /> <Badge value={open && Date.parse(schedule.ends_at) <= Date.now() ? "unfinished" : schedule.status} />
      </PageHeader>
      <div className="grid gap-8">
        {open && (
          <section className="panel">
            <h2>Mark attendance</h2>
            <p className="mb-4 mt-1 text-sm text-muted">This date is completed when you click Finish attendance. Ticked people become Attended and can get their certificate. Everyone else becomes Missed and can register again.</p>
            {!schedule.zoom_meetings && <p className="notice notice-error mb-4">Add the Zoom link below, or nobody can join.</p>}
            {waiting.length ? (
              <AttendanceList scheduleId={id} started={started}
                people={waiting.map((p) => ({ id: p.id, name: p.profiles.full_name, email: p.profiles.email, joinClickedAt: p.join_clicked_at }))} />
            ) : <Empty>Nobody has registered for this date yet.</Empty>}
          </section>
        )}
        <section className="panel">
          <h2>People</h2>
          <nav aria-label="Filter people" className="my-4 flex flex-wrap gap-2 text-sm">
            {[["All", undefined, people.length], ["Registered", "registered", totals.registered], ["Attended", "attended", totals.attended],
              ["Missed", "missed", totals.missed], ["Cancelled", "cancelled", totals.cancelled]].map(([label, value, total]) => (
              <Link key={label} href={value ? `?show=${value}` : `/admin/schedules/${id}`} scroll={false} aria-current={show === value ? "true" : undefined}
                className={`rounded-lg px-3 py-1.5 font-medium ${show === value ? "bg-brand text-white" : "border border-line hover:bg-brand-soft"}`}>{label} {total}</Link>
            ))}
          </nav>
          {listed.length ? (
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>Name</th><th>Email and phone</th><th>Status</th><th>Clicked Join</th><th>Change</th></tr></thead>
                <tbody>
                  {listed.map((person) => (
                    <tr key={person.id}>
                      <td className="font-medium"><Link href={`/admin/users/${person.user_id}`} className="hover:underline">{person.profiles.full_name}</Link><span className="block text-xs font-normal capitalize text-muted">{person.profiles.audience}</span><PersonTags student={person.profiles.is_student} /></td>
                      <td>{person.profiles.email}<span className="block text-xs text-muted">{person.profiles.phone}</span></td>
                      <td><Badge value={person.status} /></td>
                      <td>{person.join_clicked_at ? <LocalTime iso={person.join_clicked_at} /> : <span className="text-muted">No</span>}</td>
                      <td className="min-w-56">
                        {(person.status === "attended" || person.status === "missed") && (
                          <ActionForm action={correctAttendance} submit={person.status === "attended" ? "Mark missed" : "Mark attended"} buttonClass="btn btn-quiet btn-small" className="grid gap-2" confirm={`Change ${person.profiles.full_name}'s attendance?`}>
                            <input type="hidden" name="id" value={person.id} />
                            <input type="hidden" name="attended" value={String(person.status === "missed")} />
                          </ActionForm>
                        )}
                        {person.status === "attended" && (permitted.has(person.user_id) ? <p className="mt-2 text-sm text-muted">Allowed to attend again</p> : (
                          <details className="mt-2">
                            <summary className="text-sm font-medium text-brand">Allow to attend again</summary>
                            <ActionForm action={permitAgain} submit="Allow once" buttonClass="btn btn-small" className="mt-2 grid gap-2">
                              <input type="hidden" name="user_id" value={person.user_id} />
                              <input type="hidden" name="session_id" value={schedule.session_id} />
                              <label className="field">Reason<input className="input" name="reason" minLength={3} maxLength={500} required /></label>
                            </ActionForm>
                          </details>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty>Nobody to show here.</Empty>}
        </section>
        {open && (
          <section className="panel max-w-3xl">
            <h2 className="mb-4">Date settings</h2>
            <ScheduleForm schedule={schedule} joinUrl={schedule.zoom_meetings?.join_url} />
            <div className="mt-6 border-t border-line pt-5">
              <ActionForm action={cancelSchedule} submit="Cancel this date" buttonClass="btn btn-danger" confirm="Cancel this date and email everyone registered? This cannot be undone.">
                <input type="hidden" name="id" value={id} />
              </ActionForm>
            </div>
          </section>
        )}
      </div>
    </>
  );
}
