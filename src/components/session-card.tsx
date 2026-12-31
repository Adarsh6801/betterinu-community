import Link from "next/link";
import { CoverDate, LocalTime } from "@/components/local-time";
import { typeLabel } from "@/components/ui";
import type { MyRegistration, SessionListItem } from "@/features/sessions/queries";
import { sessionImageUrl } from "@/lib/env";
import { Arrow } from "./arrow";

export const SeatTag = ({ status }: { status: MyRegistration["status"] }) => (
  <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-mark ring-1 ring-white/50 px-3 py-1 text-xs font-semibold text-white">
    <svg aria-hidden viewBox="0 0 16 16" className="size-3" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M3 8.5l3.5 3.5L13 4.5" /></svg>
    {status === "registered" ? "Registered" : "Attended"}
  </span>
);

export function SessionCard({ session, mine }: { session: SessionListItem; mine?: MyRegistration }) {
  // Someone who has a seat sees their own date, not just the next one.
  const registered = mine?.status === "registered";
  const date = registered ? mine.starts_at : session.next;
  const next = session.schedules[0];
  const minutes = next && Math.round((Date.parse(next.ends_at) - Date.parse(next.starts_at)) / 60_000);
  const seats = !mine && session.left !== null && (session.left === 0 ? "Full" : session.left <= 10 ? `Only ${session.left} left` : `${session.left} seats left`);
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-white transition-[box-shadow,border-color] hover:border-brand hover:shadow-lg">
      <div className={`relative flex aspect-[16/10] flex-col justify-between overflow-hidden p-5 ${session.type === "webinar" ? "bg-deep" : "bg-brand"}`}>
        {session.image_path && (
          <>
            <img src={sessionImageUrl(session.image_path)} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition-transform duration-500 motion-safe:group-hover:scale-105" />
            <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-deep via-deep/50 to-deep/30" />
          </>
        )}
        <div className="relative flex items-start justify-between gap-3">
          <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-ink">{typeLabel(session.type)}</span>
          {mine && <SeatTag status={mine.status} />}
        </div>
        <div className="relative">{date ? <CoverDate iso={date} /> : <span className="font-display text-2xl text-white">Date coming soon</span>}</div>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <h3 className="font-display text-xl font-normal leading-tight">
          <Link href={`/sessions/${session.slug}`} className="after:absolute after:inset-0">{session.title}</Link>
        </h3>
        {session.summary && <p className="line-clamp-3 text-muted">{session.summary}</p>}
        {session.tags.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">{session.tags.map((tag) => <li key={tag.id} className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-brand-dark">{tag.name}</li>)}</ul>
        )}
        <div className="mt-auto flex items-end justify-between gap-3 border-t border-line pt-4 text-sm">
          <div>
            {date ? <p className="font-semibold"><LocalTime iso={date} /></p> : <p className="text-muted">No upcoming date yet</p>}
            {next && <p className="mt-0.5 text-muted">{minutes} minutes{seats && <>, <span className={session.left! <= 10 ? "font-semibold text-danger" : ""}>{seats}</span></>}</p>}
          </div>
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-soft text-brand transition-colors group-hover:bg-brand group-hover:text-white"><Arrow /></span>
        </div>
      </div>
    </article>
  );
}
