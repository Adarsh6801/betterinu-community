import type { Metadata } from "next";
import Link from "next/link";
import { LocalTime } from "@/components/local-time";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { containsFilter, Filters, FilterSelect, pageNumber, pageRange, Pager, TableCard, Tabs, type Query } from "@/features/admin/ui";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Registration } from "@/lib/types";

export const metadata: Metadata = { title: "Registrations" };

type Row = Registration & { profiles: { full_name: string; email: string }; schedules: { starts_at: string; sessions: { title: string } } };
const statuses = ["registered", "attended", "missed", "cancelled"];

export default async function Registrations({ searchParams }: { searchParams: Promise<Query> }) {
  await requireAdmin();
  const query = await searchParams;
  const status = statuses.includes(query.status ?? "") ? query.status! : "all";
  const page = pageNumber(query.page);
  const supabase = await createClient();
  let list = supabase.from("registrations")
    .select("*, profiles!registrations_user_id_fkey!inner(full_name, email), schedules!inner(starts_at, sessions(title))", { count: "exact" })
    .order("created_at", { ascending: false }).range(...pageRange(page));
  if (status !== "all") list = list.eq("status", status);
  if (/^[0-9a-f-]{36}$/.test(query.session ?? "")) list = list.eq("session_id", query.session!);
  const search = containsFilter(query.q, ["full_name", "email"]);
  if (search) list = list.or(search, { referencedTable: "profiles" });
  const [{ data, error, count }, sessions] = await Promise.all([list, supabase.from("sessions").select("id, title").order("title")]);
  if (error) throw new Error(error.message);
  const rows = data as unknown as Row[];
  return (
    <>
      <PageHeader title="Registrations">Everyone who registered, across all sessions.</PageHeader>
      <Tabs name="status" label="Status" value={status} query={query} options={[["all", "All"], ["registered", "Registered"], ["attended", "Attended"], ["missed", "Missed"], ["cancelled", "Cancelled"]]} />
      <Filters placeholder="Search name or email" query={query} keep={["status"]}>
        <FilterSelect name="session" label="All sessions" value={query.session} options={(sessions.data ?? []).map((s) => [s.id, s.title])} />
      </Filters>
      {rows.length ? (
        <TableCard>
          <thead><tr><th>Name</th><th>Session</th><th>Session date</th><th>Status</th><th>Registered on</th></tr></thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td><Link href={`/admin/users/${row.user_id}`} className="font-semibold text-brand hover:underline">{row.profiles.full_name || "Not given"}</Link><span className="block text-xs text-muted">{row.profiles.email}</span></td>
                <td>{row.schedules.sessions.title}</td>
                <td className="whitespace-nowrap"><Link className="hover:underline" href={`/admin/schedules/${row.schedule_id}`}><LocalTime iso={row.schedules.starts_at} /></Link></td>
                <td><Badge value={row.status} /></td>
                <td className="whitespace-nowrap text-muted"><LocalTime iso={row.created_at} /></td>
              </tr>
            ))}
          </tbody>
        </TableCard>
      ) : <Empty>No registrations match.</Empty>}
      <Pager page={page} total={count ?? 0} query={query} />
    </>
  );
}
