"use client";

import { useState } from "react";

const day = (value: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", ...options }).format(new Date(`${value}T00:00:00Z`));

/** New registrations per day. Every bar can be reached by mouse, touch or keyboard. */
export function RegistrationsChart({ days }: { days: { day: string; total: number }[] }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(4, ...days.map((d) => d.total));
  const step = Math.ceil(max / 4);
  const top = step * 4;
  const shown = active === null ? null : days[active];
  return (
    <figure>
      <div className="relative ml-7 h-44" onMouseLeave={() => setActive(null)}>
        {[0, 1, 2, 3, 4].map((line) => (
          <div key={line} aria-hidden className="absolute inset-x-0 border-t border-line" style={{ bottom: `${line * 25}%` }}>
            <span className="absolute -left-7 -translate-y-1/2 text-xs tabular-nums text-muted">{line * step}</span>
          </div>
        ))}
        <ul className="absolute inset-0 flex">
          {days.map((item, index) => (
            <li key={item.day} className="flex-1">
              <button type="button" className="flex size-full cursor-default items-end justify-center px-px outline-offset-0" aria-label={`${day(item.day, { day: "numeric", month: "long" })}: ${item.total}`}
                onMouseEnter={() => setActive(index)} onFocus={() => setActive(index)} onBlur={() => setActive(null)} onClick={() => setActive(index)}>
                <span className={`w-full max-w-6 rounded-t ${active === index ? "bg-brand-dark" : "bg-mark"}`} style={{ height: `${(item.total / top) * 100}%`, borderRadius: "4px 4px 0 0" }} />
              </button>
            </li>
          ))}
        </ul>
        {shown && active !== null && (
          <div aria-hidden className="pointer-events-none absolute -top-2 z-10 whitespace-nowrap rounded-lg bg-ink px-3 py-1.5 text-xs text-white"
            style={{ left: `${((active + 0.5) / days.length) * 100}%`, transform: `translateX(-${(active / (days.length - 1)) * 100}%)` }}>
            <strong>{shown.total}</strong> on {day(shown.day, { weekday: "short", day: "numeric", month: "short" })}
          </div>
        )}
      </div>
      <div aria-hidden className="ml-7 mt-2 flex justify-between text-xs text-muted">
        {[days[0], days[Math.floor(days.length / 2)], days.at(-1)!].map((item) => <span key={item.day}>{day(item.day, { day: "numeric", month: "short" })}</span>)}
      </div>
    </figure>
  );
}
