// Single date layer (BOLO-99). A concert day is a plain calendar date "YYYY-MM-DD" (like Temporal.PlainDate):
// all arithmetic is integer civil-calendar math, so no time zone can shift it, and no string is ever
// handed to `new Date(...)`/`Date.parse` (enforced by tests-js/no-date-string.test.js).
// Europe/Madrid offsets are computed from the EU rule (no Intl round-trips), only for .ics/JSON-LD.
// Temporal is not used yet (not in Safari); see notas/plan.md for the migration path.

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const pad = (n: number, size = 2): string => String(n).padStart(size, "0");

export interface PlainDate {
  year: number;
  month: number;
  day: number;
}

/** Days since 1970-01-01 of a civil date (proleptic Gregorian, Hinnant's algorithm). */
function daysFromCivil(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

function civilFromDays(epochDay: number): PlainDate {
  const z = epochDay + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365,
  );
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp < 10 ? mp + 3 : mp - 9;
  return { year: yoe + era * 400 + (month <= 2 ? 1 : 0), month, day };
}

/** Parses a real ISO calendar date; null for "2027-02-30", "x", etc. */
export function parsePlainDate(value: unknown): PlainDate | null {
  const match = ISO_DATE.exec(String(value));
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (month < 1 || month > 12 || day < 1) return null;
  const back = civilFromDays(daysFromCivil(year, month, day));
  return back.year === year && back.month === month && back.day === day
    ? { year, month, day }
    : null;
}

export const isPlainDate = (value: unknown): boolean => parsePlainDate(value) !== null;

export function isPlainTime(value: unknown): boolean {
  return typeof value === "string" && ISO_TIME.test(value);
}

/** Epoch day number of an ISO date (throws on an invalid date). */
export function epochDay(iso: string): number {
  const d = parsePlainDate(iso);
  if (!d) throw new RangeError(`Invalid date: ${iso}`);
  return daysFromCivil(d.year, d.month, d.day);
}

export function toIso({ year, month, day }: PlainDate): string {
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
}

export const addDays = (iso: string, days: number): string =>
  toIso(civilFromDays(epochDay(iso) + days));

/** Whole days from `from` to `to` (negative if `to` is earlier). */
export const daysBetween = (from: string, to: string): number => epochDay(to) - epochDay(from);

/** 0 = Monday ... 6 = Sunday. */
export const weekdayMonday0 = (iso: string): number => (((epochDay(iso) + 3) % 7) + 7) % 7;

export const daysInMonth = (year: number, month: number): number =>
  daysFromCivil(month === 12 ? year + 1 : year, month === 12 ? 1 : month + 1, 1) -
  daysFromCivil(year, month, 1);

/** Instant (ms) used only to feed Intl: UTC midnight of the date, so the day cannot shift. */
const utcMs = (iso: string): number => epochDay(iso) * 86_400_000;

/** Formats a plain date with Intl in the given locale (always UTC internally). */
export function formatPlainDate(
  iso: string,
  locale: string,
  options: Intl.DateTimeFormatOptions,
): string {
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(utcMs(iso));
}

export function formatPlainDateParts(
  iso: string,
  locale: string,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormatPart[] {
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).formatToParts(utcMs(iso));
}

/** "in 3 days" / "dentro de 3 días" / "mañana" via Intl.RelativeTimeFormat. */
export function relativeDays(iso: string, today: string, locale: string): string {
  return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(
    daysBetween(today, iso),
    "day",
  );
}

/** Today's date in Europe/Madrid as ISO (same criterion as the Worker). */
export function todayInMadrid(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Epoch day of the last Sunday of a month. */
function lastSunday(year: number, month: number): number {
  const last = daysFromCivil(year, month, daysInMonth(year, month));
  return last - ((((last + 4) % 7) + 7) % 7); // 1970-01-01 was Thursday
}

/** Europe/Madrid UTC offset in minutes (60 or 120) for a local wall time. Overlap resolves like Temporal "compatible"; a non-existent spring-gap time gets +02:00. */
export function madridOffsetMinutes(date: string, time = "00:00"): number {
  const { year } = parsePlainDate(date) ?? { year: 1970 };
  const [h = 0, m = 0] = time.split(":").map(Number);
  const wallMin = (epochDay(date) * 24 + h) * 60 + m; // wall time as if it were UTC
  // DST starts at 01:00 UTC on the last Sunday of March, ends at 01:00 UTC on the last Sunday of October
  const startUtc = (lastSunday(year, 3) * 24 + 1) * 60;
  const endUtc = (lastSunday(year, 10) * 24 + 1) * 60;
  const inDst = (utc: number) => utc >= startUtc && utc < endUtc;
  // Interpret the wall time with the winter offset first, then with the summer one
  const asWinter = wallMin - 60;
  const asSummer = wallMin - 120;
  if (inDst(asSummer) && inDst(asWinter)) return 120;
  if (!inDst(asSummer) && !inDst(asWinter)) return 60;
  // Ambiguous (autumn overlap) or non-existent (spring gap) wall time: summer offset (differs from Temporal in the gap; irrelevant for real concerts)
  return 120;
}

/** "+01:00" / "+02:00" */
export function madridOffsetString(date: string, time = "00:00"): string {
  const min = madridOffsetMinutes(date, time);
  return `+${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
}

/** UTC instant (ms) of a Madrid wall time (for .ics UTC stamps and ordering). */
export function madridToUtcMs(date: string, time = "00:00"): number {
  const [h = 0, m = 0] = time.split(":").map(Number);
  return ((epochDay(date) * 24 + h) * 60 + m - madridOffsetMinutes(date, time)) * 60_000;
}

/** Festival range, inclusive on both ends; null if invalid or end < start. */
export function dateRange(
  start: string,
  end: string,
): { start: string; end: string; days: number } | null {
  if (!isPlainDate(start) || !isPlainDate(end)) return null;
  const days = daysBetween(start, end) + 1;
  return days >= 1 ? { start, end, days } : null;
}
