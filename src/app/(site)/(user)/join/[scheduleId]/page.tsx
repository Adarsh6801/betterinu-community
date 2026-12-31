import type { Metadata } from "next";
import Link from "next/link";
import { LocalTime } from "@/components/local-time";
import { JoinButton } from "@/features/registrations/join-button";
import { requireUser } from "@/lib/auth";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { joinClosesAt, joinOpensAt } from "@/lib/time";
import type { Registration, Schedule, Session } from "@/lib/types";

export const metadata: Metadata = { title: "Join" };

type Props = { params: Promise<{ scheduleId: string }>; searchParams: Promise<{ error?: string }> };

export default async function Join({ params, searchParams }: Props) {
  const { scheduleId } = await params;
  const viewer = await requireUser(`/join/${scheduleId}`);
  const supabase = await createClient();
  const { data } = await supabase.from("registrations").select("*, schedules!inner(*, sessions!inner(*))")
    .eq("user_id", viewer.id).eq("schedule_id", scheduleId).maybeSingle();
  const row = data as unknown as (Registration & { schedules: Schedule & { sessions: Session } }) | null;
  const { error } = await searchParams;

  if (!row || row.status === "cancelled") {
    return (
      <div className="panel mx-auto max-w-lg text-center">
        <h1 className="text-2xl">You are not registered for this date</h1>
        <p className="my-3 text-muted">Only registered people can join.</p>
        <Link href="/sessions" className="btn">Browse sessions</Link>
      </div>
    );
  }
  const { schedules: schedule } = row;
  return (
    <div className="panel mx-auto max-w-lg text-center">
      <h1 className="text-2xl">{schedule.sessions.title}</h1>
      <p className="mt-2 font-medium"><LocalTime iso={schedule.starts_at} /></p>
      {error && <p role="alert" className="notice notice-error mt-5">{friendlyError({ message: error, code: "page" })}</p>}
      {row.status === "registered" ? (
        <>
          <JoinButton scheduleId={scheduleId} opensAt={joinOpensAt(schedule.starts_at)} closesAt={joinClosesAt(schedule.ends_at)} />
          <div className="mt-6 border-t border-line pt-5 text-left text-sm">
            <p>Enter Zoom with this name so the host can let you in:</p>
            <p className="mt-1 text-lg font-bold">{viewer.profile.full_name}</p>
            <p className="mt-3 text-muted">If the meeting restarts or you lose connection, come back here and join again.</p>
          </div>
        </>
      ) : (
        <p className="mt-5 text-muted">{row.status === "attended" ? "You attended this session." : "This date has finished."}{" "}
          <Link href="/my-sessions" className="link">Go to My sessions</Link></p>
      )}
    </div>
  );
}
