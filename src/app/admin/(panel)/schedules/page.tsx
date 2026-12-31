import type { Metadata } from "next";
import Link from "next/link";
import { LocalTime } from "@/components/local-time";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { noTotals, scheduleTotals } from "@/features/admin/queries";
import { FilterSelect, pageNumber, pageRange, Pager, TableCard, Tabs, type Query } from "@/features/admin/ui";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Schedule } from "@/lib/types";

export const metadata: Metadata = { title: "Schedule" };

type Row = Schedule & { sessions: { title: string }; zoom_meetings: { join_url: string } | null };
const views = ["upcoming", "attendance", "completed", "cancelled"];

export default async function Schedules({ searchParams }: { searchParams: Promise<Query> }) {
  await requireAdmin();
  const query = await searchParams;
  const now = new Date().toISOString();
  const page = pageNumber(query.page);
  const supabase = await createClient();
  const waiting = await supabase.from("schedules").select("id", { count: "exact", head: true }).eq("status", "scheduled").lt("ends_at", now);
  const view = views.includes(query.view ?? "") ? query.view! : "upcoming";
  let list = supabase.from("schedules").select("*, sessions!inner(title), zoom_meetings(join_url)", { count: "exact" })
    .order("starts_at", { ascending: view === "upcoming" }).range(...pageRange(page));
  if (view === "upcoming") list = list.eq("status", "scheduled").gte("ends_at", now);
  else if (view === "attendance") list = list.eq("status", "scheduled").lt("ends_at", now);
  else list = list.eq("status", view);
  const session = /^[0-9a-f-]{36}$/.test(query.session ?? "") ? query.session! : undefined;
  if (session) list = list.eq("session_id", session);
  const [{ data, error, count }, sessions] = await Promise.all([list, supabase.from("sessions").select("id, title").order("title")]);
  if (error) throw new Error(error.message);
  const rows = data as unknown as Row[];
  const totals = await scheduleTotals(rows.map((row) => row.id));
  return (
    <>
      <PageHeader title="Schedule" actions={<Link href={`/admin/schedules/new${session ? `?session=${session}` : ""}`} className="btn">Schedule a session</Link>}>The dates on which your sessions run. One session can run on many dates.</PageHeader>
      {Number(query.added) > 0 && <p role="status" className="notice notice-ok mb-5">Scheduled {Number(query.added) === 1 ? "1 date" : `${Number(query.added)} dates`}. Dates without a Zoom link are marked Missing.</p>}
      <Tabs name="view" label="Which dates" value={view} query={{ session }} options={[["upcoming", "Upcoming"], ["attendance", "Attendance to finish", waiting.count ?? 0], ["completed", "Completed"], ["cancelled", "Cancelled"]]} />
      <form className="mb-4 flex flex-wrap gap-2">
        <input type="hidden" name="view" value={view} />
        <FilterSelect name="session" label="All sessions" value={session} options={(sessions.data ?? []).map((s) => [s.id, s.title])} />
        <button className="btn btn-quiet">Apply</button>
      </form>
      {rows.length ? (
        <TableCard>
          <thead><tr><th>Date and time</th><th>Session</th><th>Zoom link</th><th>Seats</th><th>Attended</th><th>Missed</th><th><span className="sr-only">Open</span></th></tr></thead>
          <tbody>
            {rows.map((row) => {
              const t = totals.get(row.id) ?? noTotals;
              return (
                <tr key={row.id}>
                  <td className="whitespace-nowrap font-semibold"><LocalTime iso={row.starts_at} /></td>
                  <td><Link className="text-brand hover:underline" href={`/admin/sessions/${row.session_id}`}>{row.sessions.title}</Link></td>
                  <td>{row.zoom_meetings ? "Added" : <Badge value="missing" />}</td>
                  <td className="tabular-nums">{Number(t.registered) + Number(t.attended) + Number(t.missed)} of {row.seat_limit}</td>
                  <td className="tabular-nums">{t.attended}</td><td className="tabular-nums">{t.missed}</td>
                  <td className="text-right"><Link href={`/admin/schedules/${row.id}`} className="btn btn-quiet btn-small">{view === "attendance" ? "Mark attendance" : "Manage"}</Link></td>
                </tr>
              );
            })}
          </tbody>
        </TableCard>
      ) : <Empty>{view === "attendance" ? "All attendance is finished." : "No dates here."}</Empty>}
      <Pager page={page} total={count ?? 0} query={{ ...query, added: undefined }} />
    </>
  );
}
