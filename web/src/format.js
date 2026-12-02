// Date formatting with Intl; the locale is the active UI language.

/** "2027-01-15" -> e.g. "vie, 15 ene 2027" in "es". The exact text depends on the ICU version. */
export function formatDate(iso, locale = "es") {
  // The ISO date is parsed and formatted in UTC so the browser time zone cannot shift the day
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));
}
