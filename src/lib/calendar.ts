const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const clean = (text: string) => text.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, "\\n");

/** A calendar file that points at the website's join page, never at Zoom. */
export function calendarFile(event: { id: string; title: string; startsAt: string; endsAt: string; url: string }) {
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Session Site//EN", "BEGIN:VEVENT",
    `UID:${event.id}@session-site`, `DTSTAMP:${stamp(new Date().toISOString())}`,
    `DTSTART:${stamp(event.startsAt)}`, `DTEND:${stamp(event.endsAt)}`,
    `SUMMARY:${clean(event.title)}`, `DESCRIPTION:${clean(`Join from the website: ${event.url}`)}`, `URL:${event.url}`,
    "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
}
