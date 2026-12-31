import type { Metadata } from "next";
import Link from "next/link";
import { TimeZoneNote } from "@/components/local-time";
import { SessionCard } from "@/components/session-card";
import { Band, Empty, Pills } from "@/components/ui";
import { listSessions, listTags, myRegistrations } from "@/features/sessions/queries";

export const metadata: Metadata = { title: "Sessions" };

type Filter = { type?: string; tag?: string; q?: string };

export default async function Sessions({ searchParams }: { searchParams: Promise<Filter> }) {
  const filter = await searchParams;
  const [sessions, tags, mine] = await Promise.all([listSessions(filter), listTags(), myRegistrations()]);
  const option = (text: string, change: Filter) => {
    const next = { type: filter.type, tag: filter.tag, q: filter.q, ...change };
    const query = new URLSearchParams(Object.entries(next).filter((e): e is [string, string] => Boolean(e[1]))).toString();
    return { text, href: query ? `/sessions?${query}` : "/sessions", active: "type" in change ? filter.type === change.type : filter.tag === change.tag };
  };
  const upcoming = sessions.filter((session) => session.next);
  const later = sessions.filter((session) => !session.next);
  const grid = (items: typeof sessions) => (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{items.map((s) => <SessionCard key={s.id} session={s} mine={mine.get(s.id)} />)}</div>
  );
  return (
    <>
      <Band title="Webinars and workshops" intro={<TimeZoneNote />}>
        <form role="search" className="flex max-w-xl gap-2">
          {filter.type && <input type="hidden" name="type" value={filter.type} />}
          {filter.tag && <input type="hidden" name="tag" value={filter.tag} />}
          <input className="input min-h-12 rounded-full border-white px-5 sm:text-base" type="search" name="q" defaultValue={filter.q} aria-label="Search sessions" placeholder="Search by topic or speaker" />
          <button className="min-h-12 rounded-full bg-sun px-6 font-semibold text-ink hover:brightness-95">Search</button>
        </form>
        <div className="mt-5 flex flex-wrap gap-x-8 gap-y-3">
          <Pills dark label="Session type" options={[option("All types", { type: undefined }), option("Webinars", { type: "webinar" }), option("Workshops", { type: "workshop" })]} />
          <Pills dark label="Audience" options={[option("Everyone", { tag: undefined }), ...tags.map((tag) => option(tag.name, { tag: tag.slug }))]} />
        </div>
      </Band>
      {!sessions.length && <Empty>No sessions match. <Link href="/sessions" className="link">Show all sessions</Link></Empty>}
      {upcoming.length > 0 && <section><h2 className="mb-5 text-2xl">Coming up</h2>{grid(upcoming)}</section>}
      {later.length > 0 && <section className="mt-12"><h2 className="mb-5 text-2xl">New dates soon</h2>{grid(later)}</section>}
    </>
  );
}
