import { monthRange, overlaps, validRange } from "./date-range.js";
import { todayInMadrid } from "./shared/dates.ts";
import { getUserPosition, originCities, originOf, readNear, withinRadius, writeNear } from "./nearby.js";
import { matchesQuery, readQuery } from "./search.js";
import { saleState } from "./shared/sale-state.ts";
import { saleInput } from "./view.js";
// Concert filters by city and date range (pure, no DOM). URL: ?ciudad=Burgos&from=2027-03-01&to=2027-03-31
const STYLE_PATTERN = /^[a-z0-9-]+$/;
// BOLO-153: quick sale filter, a single value (the three chips exclude each other)
export const VENTA_VALUES = ["on_sale", "soon", "limited"];
const VENTA_KINDS = {
  on_sale: ["on_sale", "back_on_sale", "presale_open", "registration_open", "limited"],
  soon: ["on_sale_soon"],
  limited: ["limited"],
};

/** True if the concert matches the `venta` filter; the sale logic is always saleState. */
export function matchesVenta(concert, venta, now = new Date()) {
  return !venta || VENTA_KINDS[venta]?.includes(saleState(saleInput(concert), now).kind) === true;
}

export const NO_FILTERS = Object.freeze({ city: "", style: "" });

/** Query string -> filters. The range is validated later by sanitizeFilters; the old ?mes= / ?month= become a range. */
export function readFilters(search) {
  const params = new URLSearchParams(search ?? "");
  const style = params.get("estilo") ?? "";
  const filters = { city: params.get("ciudad") ?? "", style: STYLE_PATTERN.test(style) ? style : "" };
  const from = params.get("from");
  const to = params.get("to");
  const month = monthRange(params.get("mes") ?? params.get("month"), todayInMadrid());
  if (from || to) Object.assign(filters, { from: from ?? "", to: to ?? "" });
  else if (month) Object.assign(filters, month);
  // Only present when active, so the shape without favorites stays the same
  if (params.get("fav") === "1") filters.onlyFavorites = true;
  const q = readQuery(search);
  if (q) filters.q = q;
  const near = readNear(search);
  if (near) filters.near = near;
  if (params.get("view") === "map") filters.view = "map";
  if (params.get("festivals") === "0") filters.hideFestivals = true; // BOLO-80
  if (VENTA_VALUES.includes(params.get("venta"))) filters.venta = params.get("venta");
  return filters;
}

/** Filters -> query string ("" if there are no filters). */
export function writeFilters({ city, from, to, style, onlyFavorites, q, near, view, hideFestivals, venta }) {
  const params = new URLSearchParams();
  if (onlyFavorites) params.set("fav", "1");
  if (style) params.set("estilo", style);
  if (city) params.set("ciudad", city);
  if (from && to) {
    params.set("from", from);
    params.set("to", to);
  }
  if (q) params.set("q", q);
  writeNear(params, near);
  if (view === "map") params.set("view", "map");
  if (hideFestivals) params.set("festivals", "0");
  if (VENTA_VALUES.includes(venta)) params.set("venta", venta);
  const text = params.toString();
  return text ? `?${text}` : "";
}

// The map view is not a filter
export function hasFilters({ city, from, style, onlyFavorites, q, near, hideFestivals, venta }) {
  return Boolean(city || from || style || onlyFavorites || q || near || hideFestivals || venta);
}

/** Filter area of a concert: its `area` or, without one, its city. */
export const areaOf = (c) => c.area ?? c.city;

/** `favorites`: list or Set of favorite slugs, used only with `onlyFavorites`. */
/** True if some concert belongs to a festival (the "include festivals" checkbox is only shown then). */
export const hasFestivals = (concerts) => concerts.some((c) => c.festival);

export function filterConcerts(concerts, { city, from, to, onlyFavorites, q, near, hideFestivals, venta }, favorites = [], now = new Date()) {
  const favSet = new Set(favorites);
  // "Near" (BOLO-74): the radius is measured from the chosen city or from the in-memory position
  const base = near ? withinRadius(concerts, originOf(near, concerts), near.radius) : concerts;
  return base.filter((c) => !(hideFestivals && c.festival)).filter((c) => (!city || areaOf(c) === city) && (!from || overlaps(c, from, to))
    && (!onlyFavorites || favSet.has(c.bandSlug)) && matchesQuery(c, q) && matchesVenta(c, venta, now));
}

/**
 * Unique areas (sorted in Spanish) present in the data. `metro` lists the areas that group
 * some municipality different from the area itself (they are labelled "X and metropolitan area" (i18n)).
 */
export function filterOptions(concerts) {
  const cities = [...new Set(concerts.map(areaOf))].sort((a, b) => a.localeCompare(b, "es"));
  const metro = cities.filter((a) => concerts.some((c) => areaOf(c) === a && c.city !== a));
  // Cities with coordinates: possible origins of "near" (BOLO-74)
  return { cities, metro, places: originCities(concerts) };
}

/** Drops values that do not exist in the data; cities match ignoring case (hand-written links). */
export function sanitizeFilters({ city, from, to, style, onlyFavorites, q, near, view, hideFestivals, venta }, { cities, styles, places, today = todayInMadrid() }) {
  const found = cities.find((c) => c.toLowerCase() === (city ?? "").toLowerCase());
  const result = { city: found ?? "",
    // Without a styles list (band page) the style does not apply
    style: styles?.includes(style) ? style : "" };
  Object.assign(result, validRange(from, to, today));
  if (onlyFavorites) result.onlyFavorites = true;
  if (q) result.q = q;
  if (view === "map") result.view = "map";
  if (hideFestivals) result.hideFestivals = true;
  if (VENTA_VALUES.includes(venta)) result.venta = venta;
  // `near` by geolocation only makes sense while the position is in memory; a city must have coordinates
  const place = near?.city && (places ?? []).find((p) => p.toLowerCase() === near.city.toLowerCase());
  if (near?.geo ? getUserPosition() : place) result.near = near.geo ? near : { city: place, radius: near.radius };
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
