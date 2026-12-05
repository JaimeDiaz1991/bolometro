import { matchesQuery, readQuery } from "./search.js";
// Concert filters by city and month (pure, no DOM). URL: ?ciudad=Burgos&mes=2027-03
const STYLE_PATTERN = /^[a-z0-9-]+$/;
const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export const NO_FILTERS = Object.freeze({ city: "", month: "", style: "" });

/** Query string -> { city, month }. A malformed month is ignored. */
export function readFilters(search) {
  const params = new URLSearchParams(search ?? "");
  const month = params.get("mes") ?? "";
  const style = params.get("estilo") ?? "";
  const filters = { city: params.get("ciudad") ?? "", month: MONTH_PATTERN.test(month) ? month : "", style: STYLE_PATTERN.test(style) ? style : "" };
  // Only present when active, so the shape without favorites stays the same
  if (params.get("fav") === "1") filters.onlyFavorites = true;
  const q = readQuery(search);
  if (q) filters.q = q;
  return filters;
}

/** { city, month } -> query string ("" if there are no filters). */
export function writeFilters({ city, month, style, onlyFavorites, q }) {
  const params = new URLSearchParams();
  if (onlyFavorites) params.set("fav", "1");
  if (style) params.set("estilo", style);
  if (city) params.set("ciudad", city);
  if (month) params.set("mes", month);
  if (q) params.set("q", q);
  const text = params.toString();
  return text ? `?${text}` : "";
}

export function hasFilters({ city, month, style, onlyFavorites, q }) {
  return Boolean(city || month || style || onlyFavorites || q);
}

/** Filter area of a concert: its `area` or, without one, its city. */
export const areaOf = (c) => c.area ?? c.city;

/** `favorites`: list or Set of favorite slugs, used only with `onlyFavorites`. */
export function filterConcerts(concerts, { city, month, onlyFavorites, q }, favorites = []) {
  const favSet = new Set(favorites);
  return concerts.filter((c) => (!city || areaOf(c) === city) && (!month || c.date.startsWith(month))
    && (!onlyFavorites || favSet.has(c.bandSlug)) && matchesQuery(c, q));
}

/**
 * Unique areas (sorted in Spanish) and "YYYY-MM" months present in the data. `metro` lists the areas that group
 * some municipality different from the area itself (they are labelled "X and metropolitan area" (i18n)).
 */
export function filterOptions(concerts) {
  const cities = [...new Set(concerts.map(areaOf))].sort((a, b) => a.localeCompare(b, "es"));
  const metro = cities.filter((a) => concerts.some((c) => areaOf(c) === a && c.city !== a));
  const months = [...new Set(concerts.map((c) => c.date.slice(0, 7)))].sort();
  return { cities, metro, months };
}

/** Drops values that do not exist in the data; cities match ignoring case (hand-written links). */
export function sanitizeFilters({ city, month, style, onlyFavorites, q }, { cities, months, styles }) {
  const found = cities.find((c) => c.toLowerCase() === (city ?? "").toLowerCase());
  const result = { city: found ?? "", month: months.includes(month) ? month : "",
    // Without a styles list (band page) the style does not apply
    style: styles?.includes(style) ? style : "" };
  if (onlyFavorites) result.onlyFavorites = true;
  if (q) result.q = q;
  return result;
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

/** Bands with at least one of `concerts` (by `bandSlug`), in the order of `bands`. */
export function bandsWithConcerts(bands, concerts) {
  const slugs = new Set(concerts.map((c) => c.bandSlug).filter(Boolean));
  return bands.filter((b) => slugs.has(b.slug));
}
