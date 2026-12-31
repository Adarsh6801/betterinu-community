import Link from "next/link";
import { LocalTime } from "@/components/local-time";
import { PersonTags } from "@/components/person-tags";
import { Badge, Empty } from "@/components/ui";
import { containsFilter, Filters, FilterSelect, pageNumber, pageRange, Pager, Tabs, type Query } from "@/features/admin/ui";
import { createClient } from "@/lib/supabase/server";
import { categories, excerpt } from "./categories";
import { getPeople, postColumns, type PostRow } from "./queries";

const options: [string, string][] = [["waiting", "Waiting for an answer"], ["all", "All"], ["resolved", "Resolved"]];

/** The admin list, where posts waiting for the team come first. */
export async function DiscussionList({ query }: { query: Query }) {
  const view = options.some(([value]) => value === query.view) ? query.view! : options[0][0];
  const page = pageNumber(query.page);
  const supabase = await createClient();
  let list = supabase.from("discussions").select(postColumns, { count: "exact" })
    .order("last_activity_at", { ascending: view === "waiting" }).range(...pageRange(page));
  if (view === "waiting") list = list.eq("needs_reply", true);
  if (view === "resolved") list = list.eq("resolved", true);
  if (/^[0-9a-f-]{36}$/.test(query.session ?? "")) list = list.eq("session_id", query.session!);
  const search = containsFilter(query.q, ["title", "body"]);
  if (search) list = list.or(search);
  const [{ data, error, count }, sessions] = await Promise.all([list, supabase.from("sessions").select("id, title").order("title")]);
  if (error) throw new Error(error.message);
  const rows = data as unknown as PostRow[];
  const people = await getPeople(rows.map((row) => row.author_id));
  return (
    <>
      <Tabs name="view" label="Which posts" value={view} query={query} options={options} />
      <Filters placeholder="Search posts" query={query} keep={["view"]}>
        <FilterSelect name="session" label="All topics" value={query.session} options={(sessions.data ?? []).map((s) => [s.id, s.title])} />
      </Filters>
      {rows.length ? (
        <ul className="divide-y divide-line rounded-xl border border-line bg-white">
          {rows.map((row) => {
            const author = people[row.author_id];
            const replies = row.discussion_replies[0]?.count ?? 0;
            return (
              <li key={row.id} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 px-5 py-4">
                <div className="min-w-0 flex-1 basis-72">
                  <Link href={`/admin/discussions/${row.id}`} className="font-semibold text-brand wrap-anywhere hover:underline">{row.title ?? excerpt(row.body, 140)}</Link>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
                    <span>{author?.full_name}</span><PersonTags admin={author?.is_admin} student={author?.is_student} />
                    <span>{categories[row.category].name}</span>{row.sessions && <span>about {row.sessions.title}</span>}
                  </p>
                </div>
                <div className="text-sm text-muted sm:text-right">
                  <p className="flex items-center gap-2 sm:justify-end">{row.resolved ? <Badge value="resolved" /> : row.needs_reply && <Badge value="waiting" />}{replies} {replies === 1 ? "reply" : "replies"}</p>
                  <p className="mt-1 text-xs"><LocalTime iso={row.last_activity_at} /></p>
                </div>
              </li>
            );
          })}
        </ul>
      ) : <Empty>{view === "waiting" && !query.q && !query.session ? "Everything has been answered." : "No posts here yet."}</Empty>}
      <Pager page={page} total={count ?? 0} query={query} />
    </>
  );
}
