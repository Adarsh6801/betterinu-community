"use client";

import { useEffect, useState } from "react";

export function useNow() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** Days, hours, minutes and seconds until a time. */
export function Countdown({ to }: { to: string }) {
  const now = useNow();
  const left = now === null ? null : Math.max(0, Math.ceil((Date.parse(to) - now) / 1000));
  if (left === 0) return <p className="font-display text-2xl text-sun">Happening now</p>;
  const units = left === null ? [["days", "--"], ["hours", "--"], ["min", "--"], ["sec", "--"]]
    : [["days", Math.floor(left / 86400)], ["hours", Math.floor(left / 3600) % 24], ["min", Math.floor(left / 60) % 60], ["sec", left % 60]];
  return (
    <dl role="timer" aria-label="Time until this session starts" className="grid grid-cols-4 divide-x divide-white/15">
      {units.map(([unit, value]) => (
        <div key={unit} className="flex flex-col-reverse px-3 first:pl-0">
          <dt className="text-xs text-white/70">{unit}</dt>
          <dd className="font-display text-3xl tabular-nums">{typeof value === "number" ? String(value).padStart(2, "0") : value}</dd>
        </div>
      ))}
    </dl>
  );
}
