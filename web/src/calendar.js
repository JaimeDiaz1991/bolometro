// Calendar logic (pure, no DOM). Everything works with ISO dates and UTC, never the local time zone.
// A month is { year, month } with month 1-12.

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for a real ISO date such as "2027-02-28" ("2027-02-30" and "x" are not). */
export function isIsoDate(value) {
  const match = ISO_DATE.exec(String(value));
  if (!match) return false;
  const [, y, m, d] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

const monthOf = (iso) => ({ year: Number(iso.slice(0, 4)), month: Number(iso.slice(5, 7)) });

const pad = (n, size = 2) => String(n).padStart(size, "0");

/** Month to show first: the first concert from `today` on, else the last concert, else today's month. */
export function initialMonth(concerts, today) {
  const dates = (concerts ?? []).map((c) => c.date).filter(isIsoDate).sort();
  const next = dates.find((date) => date >= today);
  if (next) return monthOf(next);
  if (dates.length > 0) return monthOf(dates[dates.length - 1]);
  return monthOf(today);
}

/**
 * Nearest month strictly before (-1) or after (1) `month` with concerts, or null.
 * Same criterion as the grid: invalid dates and dateConfirmed === false do not count.
 */
export function adjacentConcertMonth(concerts, month, direction) {
  const index = (m) => m.year * 12 + m.month;
  const here = index(month);
  const candidates = (concerts ?? [])
    .filter((c) => c.dateConfirmed !== false && isIsoDate(c.date))
    .map((c) => monthOf(c.date))
    .filter((m) => (direction < 0 ? index(m) < here : index(m) > here))
    .sort((a, b) => index(a) - index(b));
  if (candidates.length === 0) return null;
  return direction < 0 ? candidates[candidates.length - 1] : candidates[0];
}

/** Moves a month forward or backward (n may be negative), crossing years. */
export function addMonths({ year, month }, n) {
  const index = year * 12 + (month - 1) + n;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** Weeks (Monday first) of cells { date, day, inMonth, concerts[] } that cover the month. */
export function buildMonthGrid({ year, month }, concerts = []) {
  const byDate = new Map();
  for (const concert of concerts) {
    if (concert.dateConfirmed === false) continue; // unknown performance day: no day is marked
    if (!byDate.has(concert.date)) byDate.set(concert.date, []);
    byDate.get(concert.date).push(concert);
  }
  const first = Date.UTC(year, month - 1, 1);
  const offset = (new Date(first).getUTCDay() + 6) % 7; // 0 = Monday
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const weekCount = Math.ceil((offset + daysInMonth) / 7);
  const weeks = [];
  for (let w = 0; w < weekCount; w++) {
    const week = [];
    for (let d = 0; d < 7; d++) {
      const cell = new Date(first + (w * 7 + d - offset) * 86400000);
      const date = `${pad(cell.getUTCFullYear(), 4)}-${pad(cell.getUTCMonth() + 1)}-${pad(cell.getUTCDate())}`;
      week.push({
        date,
        day: cell.getUTCDate(),
        inMonth: cell.getUTCMonth() === month - 1,
        concerts: byDate.get(date) ?? [],
      });
    }
    weeks.push(week);
  }
  return weeks;
}

/** "diciembre de 2026" (the text depends on the ICU version). */
export function monthLabel({ year, month }, locale = "es") {
  return new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(Date.UTC(year, month - 1, 1)));
}

/** Heading form: "Febrero de 2027", only the first letter capitalised (BOLO-53). */
export function monthTitle(month, locale = "es") {
  const text = monthLabel(month, locale);
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}

/** Short weekday names, Monday first. 2024-01-01 was a Monday. */
export function weekdayLabels(locale = "es") {
  const format = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
  return Array.from({ length: 7 }, (_, i) => format.format(new Date(Date.UTC(2024, 0, 1 + i))));
}

/** "15 de enero" style label for a day. */
export function dayLabel(iso, locale = "es") {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "UTC" })
    .format(new Date(`${iso}T00:00:00Z`));
}
