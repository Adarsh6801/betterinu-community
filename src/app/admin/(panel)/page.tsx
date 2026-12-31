import Link from "next/link";
import { LocalTime } from "@/components/local-time";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { RegistrationsChart } from "@/features/admin/registrations-chart";
import { seatsTaken } from "@/features/sessions/queries";
import { requireAdmin } from "@/lib/auth";
import { siteTimeZone } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { Schedule } from "@/lib/types";

type Row = Schedule & { sessions: { title: string }; zoom_meetings: { join_url: string } | null };
type Recent = { id: string; status: string; created_at: string; user_id: string; profiles: { full_name: string; email: string }; schedules: { sessions: { title: string } } };

export default async function Dashboard() {
  await requireAdmin();
  const supabase = await createClient();
  const count = (table: string) => supabase.from(table).select("id", { count: "exact", head: true });
  const [schedules, reviews, users, attended, missed, certificates, daily, recent, questions] = await Promise.all([
    supabase.from("schedules").select("*, sessions!inner(title), zoom_meetings(join_url)").eq("status", "scheduled").order("starts_at"),
    count("submissions").eq("status", "pending"), count("profiles"),
    count("registrations").eq("status", "attended"), count("registrations").eq("status", "missed"),
    count("certificates").is("revoked_at", null),
    supabase.rpc("admin_daily_registrations", { p_days: 14, p_zone: siteTimeZone }),
    supabase.from("registrations").select("id, status, created_at, user_id, profiles!registrations_user_id_fkey(full_name, email), schedules(sessions(title))")
      .order("created_at", { ascending: false }).limit(6),
    count("discussions").eq("needs_reply", true),
  ]);
  const error = schedules.error ?? daily.error ?? recent.error;
  if (error) throw new Error(error.message);
  const rows = schedules.data as unknown as Row[];
  const now = Date.now();
  const unfinished = rows.filter((row) => Date.parse(row.ends_at) < now);
  const upcoming = rows.filter((row) => Date.parse(row.ends_at) >= now);
  const taken = await seatsTaken(upcoming.slice(0, 6).map((row) => row.id));
  const finished = (attended.count ?? 0) + (missed.count ?? 0);
  const days = daily.data as { day: string; total: number }[];
  const figures: [string, string | number, string, string][] = [
    ["Users", users.count ?? 0, "Everyone with an account", "/admin/users"],
    ["Upcoming dates", upcoming.length, "Scheduled and not finished", "/admin/schedules"],
    ["Attendance rate", finished ? `${Math.round((100 * (attended.count ?? 0)) / finished)}%` : "None yet", `${attended.count ?? 0} attended, ${missed.count ?? 0} missed`, "/admin/registrations?status=attended"],
    ["Certificates", certificates.count ?? 0, "Issued and valid", "/admin/certificates"],
  ];
  const tasks: [string, string, string][] = [
    ...unfinished.map((row): [string, string, string] => [`Finish attendance for ${row.sessions.title}`, "Certificates wait until you do this", `/admin/schedules/${row.id}`]),
    ...((reviews.count ?? 0) > 0 ? [[`Review ${reviews.count} task${reviews.count === 1 ? "" : "s"}`, "People are waiting for a decision", "/admin/submissions"] as [string, string, string]] : []),
    ...((questions.count ?? 0) > 0 ? [[`Answer ${questions.count} question${questions.count === 1 ? "" : "s"}`, "People are waiting in Discussions", "/admin/discussions"] as [string, string, string]] : []),
    ...upcoming.filter((row) => !row.zoom_meetings).map((row): [string, string, string] => [`Add a Zoom link for ${row.sessions.title}`, "Nobody can join without it", `/admin/schedules/${row.id}`]),
  ];

  return (
    <>
      <PageHeader title="Dashboard" actions={<><Link href="/admin/sessions/new" className="btn btn-quiet">Add session</Link><Link href="/admin/schedules/new" className="btn">Schedule a session</Link></>} />
      <div className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line xl:grid-cols-4">
        {figures.map(([label, value, note, to]) => (
          <Link key={label} href={to} className="bg-white p-5 hover:bg-brand-soft">
            <p className="text-sm font-semibold text-muted">{label}</p>
            <p className="mt-1.5 text-3xl font-bold">{value}</p>
            <p className="mt-1 text-xs text-muted">{note}</p>
          </Link>
        ))}
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-[3fr_2fr]">
        <section className="panel">
          <h2>New registrations</h2>
          <p className="mb-7 mt-1 text-sm text-muted">{days.reduce((sum, d) => sum + Number(d.total), 0)} in the last 14 days</p>
          <RegistrationsChart days={days.map((d) => ({ day: d.day, total: Number(d.total) }))} />
        </section>
        <section className="panel">
          <h2 className="mb-3">Needs your attention</h2>
          {tasks.length ? (
            <ul className="-mx-2">
              {tasks.slice(0, 6).map(([title, why, to]) => (
                <li key={title + to}><Link href={to} className="flex items-center justify-between gap-4 rounded-lg px-2 py-2.5 hover:bg-canvas">
                  <span><span className="block text-sm font-semibold">{title}</span><span className="text-xs text-muted">{why}</span></span>
                  <span aria-hidden className="text-brand">→</span>
                </Link></li>
              ))}
              {tasks.length > 6 && <li className="px-2 pt-2 text-sm text-muted">And {tasks.length - 6} more</li>}
            </ul>
          ) : <p className="text-sm text-muted">Everything is up to date.</p>}
        </section>
        <section className="panel">
          <div className="mb-3 flex items-center justify-between"><h2>Upcoming dates</h2><Link href="/admin/schedules" className="link text-sm">Full schedule</Link></div>
          {upcoming.length ? (
            <ul className="divide-y divide-line">
              {upcoming.slice(0, 6).map((row) => {
                const filled = taken.get(row.id) ?? 0;
                return (
                  <li key={row.id}><Link href={`/admin/schedules/${row.id}`} className="grid items-center gap-x-4 gap-y-1 py-3 hover:text-brand sm:grid-cols-[1fr_9rem]">
                    <span><span className="block text-sm font-semibold">{row.sessions.title}</span><span className="text-xs text-muted"><LocalTime iso={row.starts_at} /></span></span>
                    <span className="text-xs text-muted">{filled} of {row.seat_limit} seats
                      <span aria-hidden className="mt-1 block h-1.5 rounded bg-brand-soft"><span className="block h-full rounded bg-mark" style={{ width: `${Math.min(100, (100 * filled) / row.seat_limit)}%` }} /></span></span>
                  </Link></li>
                );
              })}
            </ul>
          ) : <Empty>Nothing is scheduled yet.</Empty>}
        </section>
        <section className="panel">
          <div className="mb-3 flex items-center justify-between"><h2>Latest registrations</h2><Link href="/admin/registrations" className="link text-sm">See all</Link></div>
          <ul className="divide-y divide-line">
            {(recent.data as unknown as Recent[]).map((row) => (
              <li key={row.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0"><Link href={`/admin/users/${row.user_id}`} className="block truncate text-sm font-semibold hover:underline">{row.profiles.full_name || row.profiles.email}</Link>
                  <p className="truncate text-xs text-muted">{row.schedules.sessions.title}</p></div>
                <Badge value={row.status} />
              </li>
            ))}
          </ul>
          {!recent.data!.length && <p className="text-sm text-muted">Nobody has registered yet.</p>}
        </section>
      </div>
    </>
  );
}
