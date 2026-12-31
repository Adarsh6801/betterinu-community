function parts(date: Date, timeZone: string) {
  const values = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    }).formatToParts(date).map((part) => [part.type, part.value]),
  );
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`;
}

/** UTC time -> value for a datetime-local input, shown in the given time zone. */
export const toLocalInput = (iso: string, timeZone: string) => parts(new Date(iso), timeZone);

/** datetime-local value typed in the given time zone -> UTC date. */
export function fromLocalInput(value: string, timeZone: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const wanted = Date.parse(`${value}:00Z`);
  if (Number.isNaN(wanted)) return null;
  let guess = wanted;
  // The second pass settles times next to a daylight-saving change.
  for (let i = 0; i < 2; i++) guess += wanted - Date.parse(`${parts(new Date(guess), timeZone)}:00Z`);
  return new Date(guess);
}

const inIndia = (timeZone: string) => /^Asia\/(Kolkata|Calcutta)$/.test(timeZone);

/** The familiar short name of a time zone, such as IST or EST, when there is one. */
function zoneName(date: Date, timeZone: string) {
  const name = (locale: string) =>
    new Intl.DateTimeFormat(locale, { timeZone, timeZoneName: "short" }).formatToParts(date).find((part) => part.type === "timeZoneName")!.value;
  const names = ["en-IN", "en-US", "en-GB", "en-AU"].map(name);
  return names.find((value) => !/^(GMT|UTC)[+-]/.test(value)) ?? names[0];
}

/** `locale` sets the order of day and month. India always uses Indian format. */
export function formatDateTime(iso: string, timeZone: string, locale = "en-IN") {
  const date = new Date(iso);
  const text = new Intl.DateTimeFormat(inIndia(timeZone) || !locale.startsWith("en") ? "en-IN" : locale, {
    timeZone, weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
  }).format(date);
  return `${text} ${zoneName(date, timeZone)}`;
}

export function formatDate(iso: string, timeZone: string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));
}

export const JOIN_OPENS_MINUTES = 10;
export const JOIN_CLOSES_MINUTES = 30;
export const joinOpensAt = (startsAt: string) => Date.parse(startsAt) - JOIN_OPENS_MINUTES * 60_000;
export const joinClosesAt = (endsAt: string) => Date.parse(endsAt) + JOIN_CLOSES_MINUTES * 60_000;
