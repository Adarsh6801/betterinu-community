import Link from "next/link";
import { Arrow } from "@/components/arrow";
import { Countdown } from "@/components/countdown";
import { LocalTime } from "@/components/local-time";
import { SeatTag, SessionCard } from "@/components/session-card";
import { Empty, typeLabel } from "@/components/ui";
import { categories, categoryNames } from "@/features/discussions/categories";
import { PostRow } from "@/features/discussions/post-row";
import { latestPosts } from "@/features/discussions/queries";
import { getViewer } from "@/lib/auth";
import { listSessions, myRegistrations } from "@/features/sessions/queries";

const steps = [
  ["Ask and answer", "Post a doubt or a project. Other learners and the Betterinu team reply."],
  ["Join live on Zoom", "Save a seat in a webinar or workshop. Times are shown in your local time."],
  ["Earn your certificate", "Finish any follow-up steps, then download it. Anyone can check it is genuine."],
];

export default async function Home({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const [sessions, { deleted }, mine] = await Promise.all([listSessions(), searchParams, myRegistrations()]);
  // Posts are for members, so visitors see the categories instead.
  const posts = (await getViewer()) ? await latestPosts(5) : [];
  const upcoming = sessions.filter((session) => session.next);
  const [next] = upcoming;
  const seat = next && mine.get(next.id);
  // The countdown follows the date this person registered for, once they have one ahead.
  const nextDate = seat?.status === "registered" && Date.parse(seat.starts_at) > Date.now() ? seat.starts_at : next?.next;
  return (
    <>
      {deleted && <p role="status" className="notice notice-ok mb-6">Your account has been deleted.</p>}
      <section className="bleed -mt-10 bg-white py-14 sm:py-20">
        <h1 className="text-[clamp(3rem,8.3vw,6.15rem)] leading-[1.02]">
          <span className="mark mark-in">Betterinu</span> Community
        </h1>
        <div className="mt-10 grid items-end gap-10 lg:grid-cols-[1fr_minmax(0,27rem)]">
          <div>
            <p className="lead max-w-xl text-xl sm:text-2xl">Ask doubts, share what you build and talk through interviews with other learners and the Betterinu team.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/discussions" className="btn min-h-12 px-6">Join the discussion <Arrow /></Link>
              <Link href="/sessions" className="btn btn-quiet min-h-12 px-6">Browse sessions</Link>
            </div>
          </div>
          {next && (
            <aside aria-labelledby="next" className="rounded-xl bg-deep p-6 text-white">
              <p className="flex items-center justify-between gap-3 text-sm text-white/75">Next {typeLabel(next.type).toLowerCase()}{seat && <SeatTag status={seat.status} />}</p>
              <h2 id="next" className="mt-1 text-2xl leading-tight">{next.title}</h2>
              <p className="mb-5 mt-2 text-sm font-medium"><LocalTime iso={nextDate!} /></p>
              <Countdown to={nextDate!} />
              <Link href={seat?.status === "registered" ? `/join/${seat.schedule_id}` : `/sessions/${next.slug}`} className="mt-6 flex items-center justify-between border-t border-white/15 pt-4 font-mono text-sm font-bold text-sun">{seat?.status === "registered" ? "Open my join page" : seat ? "See details" : "See details and register"} <Arrow /></Link>
            </aside>
          )}
        </div>
      </section>
      <section className="pt-14">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-3xl">{posts.length ? "Latest posts" : "What people talk about"}</h2>
          <Link href="/discussions" className="link text-sm">See all posts</Link>
        </div>
        {posts.length
          ? <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">{posts.map((post) => <li key={post.id}><PostRow post={post} /></li>)}</ul>
          : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {categoryNames.map((name) => (
                <li key={name} className="group relative rounded-2xl border border-line bg-white p-6 transition-[box-shadow,border-color] hover:border-brand hover:shadow-lg">
                  <h3 className="flex items-center justify-between font-display text-xl font-normal"><Link href={`/discussions?category=${name}`} className="after:absolute after:inset-0">{categories[name].name}</Link><span className="text-brand"><Arrow /></span></h3>
                  <p className="mt-2 text-muted">{categories[name].about}</p>
                </li>
              ))}
            </ul>
          )}
      </section>
      <section className="py-14">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-3xl">Live sessions</h2>
          <Link href="/sessions" className="link text-sm">See all sessions</Link>
        </div>
        {upcoming.length
          ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{upcoming.slice(0, 6).map((s) => <SessionCard key={s.id} session={s} mine={mine.get(s.id)} />)}</div>
          : <Empty>New dates are on the way. Please check back soon.</Empty>}
      </section>
      <section className="bleed -mb-20 bg-deep py-16 text-white">
        <h2 className="max-w-xl text-3xl leading-tight sm:text-4xl">From doubt to <span className="mark">certificate.</span></h2>
        <ol className="mt-10 grid gap-8 md:grid-cols-3">
          {steps.map(([title, text], index) => (
            <li key={title} className="border-t-2 border-mark pt-5">
              <span aria-hidden className="font-display text-5xl text-white/20">{index + 1}</span>
              <h3 className="mt-3 text-lg">{title}</h3>
              <p className="mt-1.5 max-w-xs text-white/75">{text}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
