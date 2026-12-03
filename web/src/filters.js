// Concert filters by city and month (pure, no DOM). URL: ?ciudad=Burgos&mes=2027-03
const STYLE_PATTERN = /^[a-z0-9-]+$/;
const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export const NO_FILTERS = Object.freeze({ city: "", month: "", style: "" });

/** Query string -> { city, month }. A malformed month is ignored. */
export function readFilters(search) {
  const params = new URLSearchParams(search ?? "");
  const month = params.get("mes") ?? "";
  const style = params.get("estilo") ?? "";
  return { city: params.get("ciudad") ?? "", month: MONTH_PATTERN.test(month) ? month : "", style: STYLE_PATTERN.test(style) ? style : "" };
}

/** { city, month } -> query string ("" if there are no filters). */
export function writeFilters({ city, month, style }) {
  const params = new URLSearchParams();
  if (style) params.set("estilo", style);
  if (city) params.set("ciudad", city);
  if (month) params.set("mes", month);
  const text = params.toString();
  return text ? `?${text}` : "";
}

export function hasFilters({ city, month, style }) {
  return Boolean(city || month || style);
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
export function sanitizeFilters({ city, month, style }, { cities, months, styles }) {
  const found = cities.find((c) => c.toLowerCase() === (city ?? "").toLowerCase());
  return { city: found ?? "", month: months.includes(month) ? month : "",
    // Without a styles list (band page) the style does not apply
    style: styles?.includes(style) ? style : "" };
}

/** Bands with `style` among their own styles or descending from it (`parent` chain of /api/styles). */
export function bandsWithStyle(bands, styles, style) {
  if (!style) return bands;
  const parentOf = new Map(styles.map((s) => [s.slug, s.parent]));
  const matches = (slug) => {
    const seen = new Set();
    for (let s = slug; s && !seen.has(s); s = parentOf.get(s)) {
      if (s === style) return true;
      seen.add(s);
    }
    return false;
  };
  return bands.filter((b) => [b.styles?.primary, ...(b.styles?.secondary ?? [])].some((s) => s && matches(s)));
}
