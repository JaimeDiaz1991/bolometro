// BOLO-153: pure helpers of the useful empty state (which filters cause it, how to remove them, what goes on sale soon)
import { filterConcerts } from "./filters.js";
import { madridToUtcMs } from "./shared/dates.ts";
import { saleState } from "./shared/sale-state.ts";
import { saleInput } from "./view.js";

/** Filters without the one of `key` ("dates" removes from and to). */
export function removeFilter(filters, key) {
  const next = { ...filters };
  if (key === "dates") { delete next.from; delete next.to; }
  else if (key === "style" || key === "city") next[key] = "";
  else delete next[key];
  return next;
}

/** Keys of the active filters (same keys as the tags of the filter bar). */
export function activeKeys(f) {
  return [["style", f.style], ["city", f.city], ["dates", f.from], ["q", f.q], ["near", f.near], ["onlyFavorites", f.onlyFavorites],
    ["hideFestivals", f.hideFestivals], ["venta", f.venta]].filter(([, value]) => value).map(([key]) => key);
}

/** Keys whose individual removal gives results: those are the ones to point at. */
export function culprits(concerts, filters, favs = [], now = new Date()) {
  return activeKeys(filters).filter((key) => filterConcerts(concerts, removeFilter(filters, key), favs, now).length > 0);
}

/** The `n` concerts whose sale opens next (future instant only), nearest first: [{ concert, at (ms), opensAt }]. */
export function nearestSales(concerts, now = new Date(), n = 3) {
  const found = [];
  for (const concert of concerts) {
    const state = saleState(saleInput(concert), now);
    if (state.kind !== "on_sale_soon" || !state.opensAt) continue;
    const [date, time = "00:00"] = state.opensAt.split("T");
    const at = madridToUtcMs(date, time);
    if (at > now.getTime()) found.push({ concert, at, opensAt: state.opensAt });
  }
  return found.sort((a, b) => a.at - b.at).slice(0, n);
}
