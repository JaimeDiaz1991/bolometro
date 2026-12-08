// Pure logic: how old is a concert's data? No DOM, no texts (those live in the i18n catalogs).
import { daysUntil } from "./format.ts";

// Days (calendar days, "today" in Europe/Madrid) after which `checked_on` is considered stale.
// Change this number to make the notice appear earlier or later.
export const STALE_AFTER_DAYS = 14;

// Days after which a price's own `checked_on` is too old to show (mirror of PRICE_STALE_AFTER_DAYS in src/ticketing.py)
export const PRICE_STALE_AFTER_DAYS = 14;

// Days a «limited» availability stays valid (mirror of LIMITED_STALE_AFTER_DAYS in src/ticketing.py, BOLO-145)
export { LIMITED_STALE_AFTER_DAYS } from "./shared/sale-state.ts";

const WEEKS_FROM_DAYS = 14; // below this many days the age is shown in days
const MONTHS_FROM_DAYS = 60; // from this many days on it is shown in months
const DAYS_PER_WEEK = 7;
const DAYS_PER_MONTH = 30;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Returns null when there is nothing to warn about, or { unit: "day" | "week" | "month", count }.
 * Weeks and months are rounded down (21-27 days -> 3 weeks).
 */
export function staleness(checkedOn, today, threshold = STALE_AFTER_DAYS) {
  if (typeof checkedOn !== "string" || !ISO_DATE.test(checkedOn)) return null;
  const days = -daysUntil(checkedOn, today);
  if (!Number.isFinite(days) || days <= threshold) return null;
  if (days < WEEKS_FROM_DAYS) return { unit: "day", count: days };
  if (days < MONTHS_FROM_DAYS) return { unit: "week", count: Math.floor(days / DAYS_PER_WEEK) };
  return { unit: "month", count: Math.floor(days / DAYS_PER_MONTH) };
}

/** true if `checkedOn` is a valid ISO date not older than PRICE_STALE_AFTER_DAYS (a stale price is treated as unknown). */
export function isPriceFresh(checkedOn, today, threshold = PRICE_STALE_AFTER_DAYS) {
  if (typeof checkedOn !== "string" || !ISO_DATE.test(checkedOn)) return false;
  const days = -daysUntil(checkedOn, today);
  return Number.isFinite(days) && days <= threshold;
}
