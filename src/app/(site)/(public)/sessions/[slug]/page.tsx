import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { DateTile, LocalTime, TimeZoneNote } from "@/components/local-time";
import { SeatTag } from "@/components/session-card";
import { typeLabel } from "@/components/ui";
import { register } from "@/features/registrations/actions";
import { getSession, seatsTaken } from "@/features/sessions/queries";
import { getViewer } from "@/lib/auth";
import { sessionImageUrl } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { Registration, Schedule } from "@/lib/types";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const session = await getSession((await params).slug);
  return session ? { title: session.title, description: session.summary } : {};
}

export default async function SessionPage({ params }: Props) {
  const session = await getSession((await params).slug);
  if (!session) notFound();
  const supabase = await createClient();
  const viewer = await getViewer();
  const [taken, mine, permit] = await Promise.all([
    seatsTaken(session.schedules.map((s) => s.id)),
    viewer ? supabase.from("registrations").select("*").eq("user_id", viewer.id).eq("session_id", session.id) : null,
    viewer ? supabase.from("attendance_permits").select("id").eq("user_id", viewer.id).eq("session_id", session.id)
      .is("used_by_registration", null).maybeSingle() : null,
  ]);
  const registrations = (mine?.data ?? []) as Registration[];
  const attended = registrations.some((r) => r.status === "attended");
  const active = registrations.find((r) => r.status === "registered");
  const blocked = attended && !permit?.data;

  function action(schedule: Schedule, left: number) {
    if (active?.schedule_id === schedule.id) return <div className="flex flex-wrap items-center gap-3"><SeatTag status="registered" /><Link href={`/join/${schedule.id}`} className="btn btn-quiet">Open join page</Link></div>;
    if (active || blocked) return null;
    if (left <= 0) return <span className="text-sm font-semibold text-muted">Full</span>;
    if (!viewer) return <Link href={`/sign-in?next=/sessions/${session!.slug}`} className="btn">Sign in to register</Link>;
    return (
      <ActionForm action={register} submit="Register" className="grid justify-items-end gap-2">
        <input type="hidden" name="scheduleId" value={schedule.id} />
        <input type="hidden" name="returnTo" value={`/sessions/${session!.slug}`} />
      </ActionForm>
    );
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[3fr_2fr]">
      <article>
        <p className="text-lg font-bold text-brand">{typeLabel(session.type)}</p>
        <h1 className="mt-2 text-4xl leading-[1.08] sm:text-6xl">{session.title}</h1>
        {session.summary && <p className="lead mt-5 max-w-prose text-xl">{session.summary}</p>}
        {session.speaker && <p className="mt-5">With <strong>{session.speaker}</strong></p>}
        {session.tags.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-2">
            {session.tags.map((tag) => <li key={tag.id} className="rounded-md bg-brand-soft px-2.5 py-1 text-sm font-semibold text-brand-dark">{tag.name}</li>)}
          </ul>
        )}
        {session.image_path
          && <img src={sessionImageUrl(session.image_path)} alt="" className="mt-6 aspect-[2/1] w-full rounded-xl object-cover" />}
        <div className="mt-6 max-w-prose whitespace-pre-line border-t border-line pt-6 leading-relaxed">{session.description}</div>
      </article>
      <section className="panel self-start border-t-4 border-t-mark lg:sticky lg:top-24" aria-labelledby="dates">
        <h2 id="dates" className="text-2xl">Save your seat</h2>
        <p className="hint mt-1"><TimeZoneNote /></p>
        {blocked && <p className="notice notice-warn mt-4">You have already attended this session, so you cannot register again. <Link className="link" href="/my-sessions">See my sessions</Link></p>}
        {attended && !blocked && !active && <p className="notice notice-ok mt-4">The organiser has allowed you to attend this session once more.</p>}
        {active && <p className="notice notice-ok mt-4">You have a seat. To switch dates, cancel it first in <Link className="link" href="/my-sessions">My sessions</Link>.</p>}
        {session.schedules.length ? (
          <ul className="mt-2 divide-y divide-line">
            {session.schedules.map((schedule) => {
              const left = Math.max(0, schedule.seat_limit - (taken.get(schedule.id) ?? 0));
              return (
                <li key={schedule.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <DateTile iso={schedule.starts_at} />
                  <div className="min-w-40 flex-1">
                    <p className="font-semibold"><LocalTime iso={schedule.starts_at} /></p>
                    <p className="text-sm text-muted">
                      {Math.round((Date.parse(schedule.ends_at) - Date.parse(schedule.starts_at)) / 60_000)} minutes, {left} {left === 1 ? "seat" : "seats"} left
                    </p>
                  </div>
                  {action(schedule, left)}
                </li>
              );
            })}
          </ul>
        ) : <p className="mt-3 text-muted">There is no upcoming date yet. Please check back soon.</p>}
        <p className="mt-4 border-t border-line pt-4 text-sm">Have a doubt? <Link className="link" href={`/discussions/new?session=${session.id}`}>Ask about this session</Link> or <Link className="link" href={`/discussions?session=${session.id}`}>read the posts</Link></p>
      </section>
    </div>
  );
}
