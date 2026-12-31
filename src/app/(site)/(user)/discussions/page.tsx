import type { Metadata } from "next";
import Link from "next/link";
import { LocalTime } from "@/components/local-time";
import { Band, Empty, Pills, typeLabel } from "@/components/ui";
import { containsFilter, pageNumber, pageRange, Pager, Tabs, type Query } from "@/features/admin/ui";
import { categories, categoryNames, isCategory } from "@/features/discussions/categories";
import { PostRow } from "@/features/discussions/post-row";
import { postColumns, toPosts, type PostRow as Row } from "@/features/discussions/queries";
import { listSessions } from "@/features/sessions/queries";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Discuss" };

const views: [string, string][] = [["all", "All posts"], ["mine", "My posts"], ["waiting", "Waiting for an answer"], ["resolved", "Resolved"]];
const sorts = { newest: "created_at", votes: "score", active: "last_activity_at" } as const;
const sortNames = { newest: "Newest", votes: "Most votes", active: "Recently active" } as const;
const address = (query: Query) => {
  const text = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => Boolean(e[1]))).toString();
  return text ? `/discussions?${text}` : "/discussions";
};

export default async function Discussions({ searchParams }: { searchParams: Promise<Query> }) {
  const given = await searchParams;
  // Only known filters are kept, so odd addresses still work.
  const query: Query = {
    category: isCategory(given.category) ? given.category : undefined, view: views.some(([v]) => v === given.view) ? given.view : undefined,
    sort: given.sort && given.sort in sorts ? given.sort : undefined, tag: given.tag, q: given.q,
    session: /^[0-9a-f-]{36}$/.test(given.session ?? "") ? given.session : undefined,
  };
  const viewer = await requireUser(address(query));
  const view = query.view ?? "all";
  const sort = (query.sort ?? "newest") as keyof typeof sorts;
  const page = pageNumber(given.page);
  const supabase = await createClient();
  let list = supabase.from("discussions").select(postColumns, { count: "exact" })
    .order("pinned", { ascending: false }).order(sorts[sort], { ascending: false }).order("id").range(...pageRange(page));
  if (query.category) list = list.eq("category", query.category);
  if (view === "mine") list = list.eq("author_id", viewer.id);
  if (view === "waiting") list = list.eq("needs_reply", true);
  if (view === "resolved") list = list.eq("resolved", true);
  if (query.session) list = list.eq("session_id", query.session);
  if (query.tag) list = list.contains("tags", [query.tag]);
  const search = containsFilter(query.q, ["title", "body"]);
  if (search) list = list.or(search);
  const [{ data, error, count }, tags, sessions] = await Promise.all([list, supabase.rpc("popular_tags"), listSessions()]);
  if (error ?? tags.error) throw new Error((error ?? tags.error)!.message);
  const posts = await toPosts(data as unknown as Row[]);
  const about = sessions.find((session) => session.id === query.session);
  const next = sessions.find((session) => session.next);
  const write = `/discussions/new${address({ category: query.category, session: query.session }).slice("/discussions".length)}`;
  return (
    <>
      <Band title="Discuss" intro="Ask doubts, share what you build and swap interview stories."
        aside={<Link href={write} className="inline-flex min-h-12 items-center rounded-full bg-sun px-6 font-semibold text-ink hover:brightness-95">New post</Link>}>
        <Pills dark label="Category" options={[{ text: "All", href: address({ ...query, category: undefined }), active: !query.category },
          ...categoryNames.map((name) => ({ text: categories[name].name, href: address({ ...query, category: name }), active: query.category === name }))]} />
      </Band>
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <section aria-label="Posts">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <form role="search" className="w-full sm:w-72">
              {Object.entries(query).map(([name, value]) => name !== "q" && value && <input key={name} type="hidden" name={name} value={value} />)}
              <input className="input rounded-full px-4" type="search" name="q" defaultValue={query.q} aria-label="Search posts" placeholder="Search posts" />
            </form>
            <nav aria-label="Sort by" className="flex gap-1 text-sm font-semibold sm:ml-auto">
              {(Object.keys(sorts) as (keyof typeof sorts)[]).map((name) => (
                <Link key={name} href={address({ ...query, sort: name === "newest" ? undefined : name })} scroll={false} aria-current={sort === name ? "true" : undefined}
                  className={`rounded-full px-3 py-1.5 ${sort === name ? "bg-brand-soft text-brand-dark" : "text-muted hover:text-ink"}`}>{sortNames[name]}</Link>
              ))}
            </nav>
          </div>
          <Tabs name="view" label="Which posts" value={view} query={query} options={views} />
          {(query.tag || about) && (
            <p className="mb-4 flex flex-wrap items-center gap-2 text-sm">Showing
              {query.tag && <Link href={address({ ...query, tag: undefined })} aria-label={`Remove the tag ${query.tag}`} className="rounded-full bg-ink px-3 py-1 font-semibold text-white">{query.tag} <span aria-hidden>×</span></Link>}
              {about && <Link href={address({ ...query, session: undefined })} aria-label={`Remove the session ${about.title}`} className="rounded-full bg-ink px-3 py-1 font-semibold text-white">{about.title} <span aria-hidden>×</span></Link>}
            </p>
          )}
          {posts.length
            ? <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">{posts.map((post) => <li key={post.id}><PostRow post={post} /></li>)}</ul>
            : <Empty>No posts here yet. <Link href={write} className="link">Write the first one</Link></Empty>}
          {(count ?? 0) > posts.length && <Pager page={page} total={count ?? 0} query={query} />}
        </section>
        <aside className="grid gap-5 lg:sticky lg:top-20">
          {(tags.data as { tag: string; posts: number }[]).length > 0 && (
            <section className="rounded-2xl border border-line bg-white p-5">
              <h2 className="mb-3 text-base">Popular tags</h2>
              <ul className="flex flex-wrap gap-2">{(tags.data as { tag: string; posts: number }[]).map(({ tag, posts: total }) => (
                <li key={tag}><Link href={address({ ...query, tag })} className="inline-flex gap-1.5 rounded-full bg-[#e8eeea] px-3 py-1 text-sm hover:bg-brand-soft">{tag}<span className="text-muted">{total}</span></Link></li>
              ))}</ul>
            </section>
          )}
          {next && (
            <section className="rounded-2xl bg-deep p-5 text-white">
              <p className="text-sm text-white/75">Next {typeLabel(next.type).toLowerCase()}</p>
              <h2 className="mt-1 text-lg leading-tight"><Link href={`/sessions/${next.slug}`} className="hover:underline">{next.title}</Link></h2>
              <p className="mt-2 text-sm"><LocalTime iso={next.next!} /></p>
            </section>
          )}
          <section className="rounded-2xl border border-line bg-white p-5 text-sm">
            <h2 className="mb-2 text-base">Keep it useful</h2>
            <ul className="list-disc space-y-1.5 pl-4 text-muted"><li>Search before you ask.</li><li>Paste code as text in a code block.</li><li>Be kind, and leave out private details.</li></ul>
          </section>
        </aside>
      </div>
    </>
  );
}
