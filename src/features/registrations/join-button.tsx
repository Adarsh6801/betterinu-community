"use client";

import { useNow } from "@/components/countdown";

function countdown(ms: number) {
  const total = Math.ceil(ms / 1000);
  const [days, hours, minutes, seconds] = [Math.floor(total / 86400), Math.floor(total / 3600) % 24, Math.floor(total / 60) % 60, total % 60];
  if (days) return `${days} d ${hours} h`;
  if (hours) return `${hours} h ${minutes} min`;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/** The server checks the time again, so changing the clock on this device opens nothing. */
export function JoinButton({ scheduleId, opensAt, closesAt }: { scheduleId: string; opensAt: number; closesAt: number }) {
  const now = useNow();
  if (now === null) return <p className="mt-6 h-12" />;
  if (now > closesAt) return <p className="notice notice-warn mt-6">This session has finished. The organiser is confirming attendance.</p>;
  if (now < opensAt) {
    return (
      <div className="mt-6">
        <p className="text-sm text-muted">The Join button opens in</p>
        <p className="font-display text-5xl tabular-nums text-brand">{countdown(opensAt - now)}</p>
      </div>
    );
  }
  return (
    <form action={`/api/join/${scheduleId}`} method="post" className="mt-6">
      <button className="btn w-full py-3 text-base">Join on Zoom</button>
    </form>
  );
}
