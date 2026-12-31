import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Empty, PageHeader, typeLabel } from "@/components/ui";
import { containsFilter, Filters, FilterSelect, pageNumber, pageRange, Pager, TableCard, Tabs, type Query } from "@/features/admin/ui";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Schedule, Session } from "@/lib/types";

export const metadata: Metadata = { title: "Sessions" };

type Row = Session & { requirements: { type: string }[]; certificate_templates: { name: string } | null; schedules: Pick<Schedule, "id" | "starts_at" | "ends_at" | "status">[] };

export default async function AdminSessions({ searchParams }: { searchParams: Promise<Query> }) {
  await requireAdmin();
  const query = await searchParams;
  const status = ["published", "draft", "archived"].includes(query.status ?? "") ? query.status! : "all";
  const page = pageNumber(query.page);
  const supabase = await createClient();
  let list = supabase.from("sessions").select("*, schedules(id, starts_at, ends_at, status), requirements(type), certificate_templates(name)", { count: "exact" }).order("created_at", { ascending: false }).range(...pageRange(page));
  if (status !== "all") list = list.eq("status", status);
  if (query.type === "webinar" || query.type === "workshop") list = list.eq("type", query.type);
  const search = containsFilter(query.q, ["title", "speaker"]);
  if (search) list = list.or(search);
  const { data, error, count } = await list;
  if (error) throw new Error(error.message);
  const rows = data as unknown as Row[];
  return (
    <>
      <PageHeader title="Sessions" actions={<Link href="/admin/sessions/new" className="btn">Add session</Link>}>The content of each webinar or workshop: details, questions and certificate. Put them on dates in <Link className="link" href="/admin/schedules">Schedule</Link>.</PageHeader>
      <Tabs name="status" label="Status" value={status} query={query} options={[["all", "All"], ["published", "Published"], ["draft", "Drafts"], ["archived", "Archived"]]} />
      <Filters placeholder="Search title or speaker" query={query} keep={["status"]}>
        <FilterSelect name="type" label="All types" value={query.type} options={[["webinar", "Webinars"], ["workshop", "Workshops"]]} />
      </Filters>
      {rows.length ? (
        <TableCard>
          <thead><tr><th>Session</th><th>Status</th><th>To get the certificate</th><th>Certificate design</th><th>Upcoming dates</th></tr></thead>
          <tbody>
            {rows.map((row) => {
              const upcoming = row.schedules.filter((s) => s.status === "scheduled" && Date.parse(s.ends_at) > Date.now()).length;
              const steps = ["quiz", "task", "feedback"].filter((type) => row.requirements.some((r) => r.type === type));
              return (
                <tr key={row.id}>
                  <td><Link href={`/admin/sessions/${row.id}`} className="font-semibold text-brand hover:underline">{row.title}</Link>
                    <span className="block text-xs text-muted">{typeLabel(row.type)}{row.speaker && `, ${row.speaker}`}</span></td>
                  <td><Badge value={row.status} /></td>
                  <td>Attend{steps.map((step) => `, ${step}`)}</td>
                  <td>{row.certificate_templates?.name ?? <span className="text-muted">None</span>}</td>
                  <td>{upcoming ? <Link className="link" href={`/admin/schedules?session=${row.id}`}>{upcoming}</Link>
                    : row.status !== "archived" ? <Link className="link" href={`/admin/schedules/new?session=${row.id}`}>Schedule it</Link> : <span className="text-muted">None</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </TableCard>
      ) : <Empty>{query.q || status !== "all" || query.type ? "No sessions match." : "Add your first webinar or workshop."}</Empty>}
      <Pager page={page} total={count ?? 0} query={query} />
    </>
  );
}
