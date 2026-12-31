"use client";

import { useEffect, useSyncExternalStore } from "react";
import { saveTimeZone } from "@/features/auth/actions";
import { siteTimeZone } from "@/lib/env";
import { formatDateTime } from "@/lib/time";

const never = () => () => {};
const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const useZone = () => useSyncExternalStore(never, deviceZone, () => siteTimeZone);
const useLocale = () => useSyncExternalStore(never, () => navigator.language, () => "en-IN");

/** Shows a time in the visitor's own time zone. */
export function LocalTime({ iso }: { iso: string }) {
  return <time dateTime={iso}>{formatDateTime(iso, useZone(), useLocale())}</time>;
}

const minute = () => Math.floor(Date.now() / 60_000);

/** "3 hours ago", with the full time on hover. */
export function TimeAgo({ iso }: { iso: string }) {
  const now = useSyncExternalStore(never, minute, () => null);
  const full = formatDateTime(iso, useZone(), useLocale());
  let text = full;
  if (now !== null) {
    const minutes = Math.max(0, now - Math.floor(Date.parse(iso) / 60_000));
    const [value, unit]: [number, Intl.RelativeTimeFormatUnit] = minutes < 60 ? [minutes, "minute"] : minutes < 1440 ? [minutes / 60, "hour"]
      : minutes < 43_200 ? [minutes / 1440, "day"] : minutes < 525_600 ? [minutes / 43_200, "month"] : [minutes / 525_600, "year"];
    text = minutes < 1 ? "just now" : new Intl.RelativeTimeFormat("en").format(-Math.floor(value), unit);
  }
  return <time dateTime={iso} title={full}>{text}</time>;
}

/** The day as large type, for a session's cover. */
export function CoverDate({ iso }: { iso: string }) {
  const timeZone = useZone();
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone, ...options }).format(new Date(iso));
  return (
    <span aria-hidden className="flex items-end gap-3 text-white">
      <span className="font-display text-7xl leading-[0.8] tabular-nums">{part({ day: "numeric" })}</span>
      <span className="font-semibold leading-tight"><span className="block text-sun">{part({ month: "long" })}</span>{part({ weekday: "long" })}</span>
    </span>
  );
}

/** A calendar tile with the visitor's own local day. */
export function DateTile({ iso }: { iso: string }) {
  const timeZone = useZone();
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone, ...options }).format(new Date(iso));
  return (
    <span aria-hidden className="grid w-16 shrink-0 justify-items-center rounded-lg bg-deep pb-2 pt-1.5 text-white">
      <span className="text-xs font-semibold text-sun">{part({ month: "short" })}</span>
      <span className="font-display text-3xl leading-none">{part({ day: "numeric" })}</span>
    </span>
  );
}

export function TimeZoneNote() {
  const timeZone = useZone();
  const name = new Intl.DateTimeFormat("en-IN", { timeZone, timeZoneName: "long" }).formatToParts(new Date())
    .find((part) => part.type === "timeZoneName")!.value;
  return <>All times are in your local time ({name}).</>;
}

/** Saves the device's time zone for a signed-in person, so emails match what they see here. */
export function RememberTimeZone({ saved }: { saved: string | null }) {
  useEffect(() => {
    const zone = deviceZone();
    if (zone && zone !== saved) saveTimeZone(zone).catch(() => {});
  }, [saved]);
  return null;
}
