// Date range logic (BOLO-111, pure, no DOM). Plain ISO dates, never the local time zone.
// A month is { year, month } with month 1-12.
import { addDays, daysInMonth, formatPlainDate, isPlainDate, toIso, weekdayMonday0 } from "./shared/dates.ts";

/** End of a range with only a `from` (the no-JS form, BOLO-175). */
export const OPEN_END = "9999-12-31";

export const PRESETS = ["any", "today", "weekend", "7d", "30d", "3m"];

export const monthOf = (iso) => ({ year: Number(iso.slice(0, 4)), month: Number(iso.slice(5, 7)) });

export function addMonths({ year, month }, n) {
  const index = year * 12 + (month - 1) + n;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

export const monthKey = ({ year, month }) => `${year}-${String(month).padStart(2, "0")}`;

/** Cells of a month, Monday first: ISO date, or null for the blanks before day 1. */
export function monthCells({ year, month }) {
  const first = toIso({ year, month, day: 1 });
  return [...Array(weekdayMonday0(first)).fill(null),
    ...Array.from({ length: daysInMonth(year, month) }, (_, i) => addDays(first, i))];
}

/** { from, to } of "YYYY-MM"; the current month starts today. null if malformed. */
export function monthRange(ym, today) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym ?? "")) return null;
  const { year, month } = monthOf(ym);
  const from = `${ym}-01`;
  return { from: today.startsWith(ym) ? today : from, to: addDays(from, daysInMonth(year, month) - 1) };
}

/** Range of a shortcut; null for "any". The weekend is Friday to Sunday, from today if already started. */
export function presetRange(id, today) {
  if (id === "today") return { from: today, to: today };
  if (id === "weekend") {
    const weekday = weekdayMonday0(today); // 4 = Friday, 6 = Sunday
    return { from: weekday >= 4 ? today : addDays(today, 4 - weekday), to: addDays(today, 6 - weekday) };
  }
  if (id === "7d") return { from: today, to: addDays(today, 6) };
  if (id === "30d") return { from: today, to: addDays(today, 29) };
  if (id === "3m") {
    const target = addMonths(monthOf(today), 3);
    const day = Math.min(Number(today.slice(8)), daysInMonth(target.year, target.month));
    return { from: today, to: addDays(toIso({ ...target, day }), -1) };
  }
  return null;
}

/** First tap starts a range, the second closes it (in either order), the third starts again. */
export function pickDay({ from, pending }, day) {
  if (!pending || !from) return { from: day, to: day, pending: true };
  const [start, end] = [from, day].sort();
  return { from: start, to: end, pending: false };
}

/** Returns the usable range, or null: malformed, incomplete, inverted or entirely past. A past `from` is clipped. */
export function validRange(from, to, today) {
  if (!isPlainDate(from) || !isPlainDate(to) || from > to || to < today) return null;
  return { from: from < today ? today : from, to };
}

/** A multi-day event matches if any of its days falls in the range. */
export const overlaps = (c, from, to) => c.date <= to && (c.dateEnd ?? c.date) >= from;

export function daysWithConcerts(concerts) {
  const days = new Set();
  for (const c of concerts) {
    if (!isPlainDate(c.date)) continue;
    const end = c.dateEnd ?? c.date;
    for (let day = c.date, i = 0; day <= end && i < 60; day = addDays(day, 1), i++) days.add(day);
  }
  return days;
}

const shortDay = (iso, locale) => formatPlainDate(iso, locale, { day: "numeric", month: "short" });

export function rangeLabel(from, to, locale = "es", anyText = "") {
  if (!from) return anyText;
  if (to === OPEN_END) return `${shortDay(from, locale)} \u2013 \u2026`;
  return from === to ? shortDay(from, locale) : `${shortDay(from, locale)} \u2013 ${shortDay(to, locale)}`;
}

/** "15 de enero" */
export const dayLabel = (iso, locale = "es") => formatPlainDate(iso, locale, { day: "numeric", month: "long" });

export const monthName = (iso, locale = "es") => formatPlainDate(iso, locale, { month: "long" });

export const monthLabel = ({ year, month }, locale = "es") =>
  formatPlainDate(toIso({ year, month, day: 1 }), locale, { month: "long", year: "numeric" });

/** Heading form: only the first letter capitalised (BOLO-53). */
export function monthTitle(month, locale = "es") {
  const text = monthLabel(month, locale);
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}

/** Short weekday names, Monday first. 2024-01-01 was a Monday. */
export const weekdayLabels = (locale = "es") =>
  Array.from({ length: 7 }, (_, i) => formatPlainDate(`2024-01-0${i + 1}`, locale, { weekday: "short" }));
