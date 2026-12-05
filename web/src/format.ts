// Date and price formatting with Intl; the locale is the active UI language.
import { t as translate } from "./i18n.js";

// i18next can return objects in its types; our keys always resolve to text
const t = (key: string, options: Record<string, unknown>): string =>
  String(translate(key, options));

/** Price as it comes from the API (all fields optional except min). */
export interface Price {
  min?: number;
  max?: number | null;
  currency?: string;
  fees?: number;
  fees_included?: boolean;
  door_min?: number;
}

export interface FormattedPrice {
  text: string;
  feesText: string | null;
  doorText: string | null;
}

/** "2027-01-15" -> e.g. "vie, 15 ene 2027" in "es". The exact text depends on the ICU version. */
export function formatDate(iso: string, locale = "es"): string {
  // The ISO date is parsed and formatted in UTC so the browser time zone cannot shift the day
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));
}

/** "2027-04-29","2027-05-01" -> "29 abr - 1 may" (no weekday or year; the exact text depends on ICU). */
export function formatDateRange(start: string, end: string, locale = "es"): string {
  const format = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const text = (iso: string) => format.format(new Date(`${iso}T00:00:00Z`)).replace(/\./g, "");
  return `${text(start)} \u2013 ${text(end)}`;
}

/** "2027-01-15" -> { day: "15", month: "ene", weekday: "vie" } for the date block (no year). */
export function formatDateParts(
  iso: string,
  locale = "es",
): { day: string; month: string; weekday: string } {
  const parts = new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).formatToParts(new Date(`${iso}T00:00:00Z`));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    day: get("day"),
    month: get("month").replace(/\.$/, ""),
    weekday: get("weekday").replace(/\.$/, ""),
  };
}

/** Whole days from `today` to `iso` (both "YYYY-MM-DD"); negative if `iso` is in the past. */
export function daysUntil(iso: string, today: string): number {
  return Math.round(
    (Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000,
  );
}

/** Today's date in Europe/Madrid as "YYYY-MM-DD" (same criterion as the Worker). */
export function todayMadrid(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

// "18 EUR" style amount: no decimals for whole numbers, two otherwise
function formatAmount(value: number, currency: string, locale: string): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value);
}

/**
 * Price from the API -> { text, feesText, doorText } already localized, or null if there is no price.
 * Only min: "from X"; min < max: range; min == max: single amount.
 */
export function formatPrice(price: Price | null | undefined, locale = "es"): FormattedPrice | null {
  if (!price || typeof price.min !== "number") return null;
  const currency = price.currency ?? "EUR";
  const amount = (n: number) => formatAmount(n, currency, locale);
  let text: string;
  if (price.max === null || price.max === undefined)
    text = t("priceFrom", { amount: amount(price.min), lng: locale });
  else if (price.max > price.min)
    text = t("priceRange", { min: amount(price.min), max: amount(price.max), lng: locale });
  else text = amount(price.min);
  const feesText =
    price.fees_included === true
      ? t("priceFeesIncluded", { lng: locale })
      : price.fees_included === false
        ? typeof price.fees === "number"
          ? t("priceFeesAmount", { amount: amount(price.fees), lng: locale })
          : t("priceFeesExtra", { lng: locale })
        : null;
  const doorText =
    typeof price.door_min === "number"
      ? t("priceDoor", { amount: amount(price.door_min), lng: locale })
      : null;
  return { text, feesText, doorText };
}
