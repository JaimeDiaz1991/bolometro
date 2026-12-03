// Concert filters by city and month (pure, no DOM). URL: ?ciudad=Burgos&mes=2027-03
const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export const NO_FILTERS = Object.freeze({ city: "", month: "" });

/** Query string -> { city, month }. A malformed month is ignored. */
export function readFilters(search) {
  const params = new URLSearchParams(search ?? "");
  const month = params.get("mes") ?? "";
  return { city: params.get("ciudad") ?? "", month: MONTH_PATTERN.test(month) ? month : "" };
}

/** { city, month } -> query string ("" if there are no filters). */
export function writeFilters({ city, month }) {
  const params = new URLSearchParams();
  if (city) params.set("ciudad", city);
  if (month) params.set("mes", month);
  const text = params.toString();
  return text ? `?${text}` : "";
}

export function hasFilters({ city, month }) {
  return Boolean(city || month);
}

export function filterConcerts(concerts, { city, month }) {
  return concerts.filter((c) => (!city || c.city === city) && (!month || c.date.startsWith(month)));
}

/** Unique sorted cities and "YYYY-MM" months present in the data. */
export function filterOptions(concerts) {
  const cities = [...new Set(concerts.map((c) => c.city))].sort((a, b) => a.localeCompare(b));
  const months = [...new Set(concerts.map((c) => c.date.slice(0, 7)))].sort();
  return { cities, months };
}

/** Drops values that do not exist in the data; cities match ignoring case (hand-written links). */
export function sanitizeFilters({ city, month }, { cities, months }) {
  const found = cities.find((c) => c.toLowerCase() === (city ?? "").toLowerCase());
  return { city: found ?? "", month: months.includes(month) ? month : "" };
}
