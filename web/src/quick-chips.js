// BOLO-153: quick filter chips under the search bar. Pure part (range, chip <-> URL, counts) + render.
import { addDays, todayInMadrid, weekdayMonday0 } from "./shared/dates.ts";
import { filterConcerts } from "./filters.js";
import { favorites } from "./favorites.js";
import { t } from "./i18n.js";

/** The three sale chips share one `?venta=`: pressing one replaces the other. */
export const CHIPS = ["weekend", "on_sale", "soon", "limited", "favorites"];
const LABELS = { weekend: "chipWeekend", on_sale: "chipOnSale", soon: "chipSoon", limited: "chipLimited", favorites: "chipFavorites" };
export const ventaLabel = (venta) => t(LABELS[venta]);

/** Friday to Sunday of this weekend (Madrid); on Saturday or Sunday, today to Sunday. */
export function weekendRange(today = todayInMadrid()) {
  const day = weekdayMonday0(today); // Monday = 0
  if (day >= 5) return { from: today, to: addDays(today, 6 - day) };
  const friday = addDays(today, 4 - day);
  return { from: friday, to: addDays(friday, 2) };
}

/** Is the chip active for these filters? */
export function chipActive(id, filters, today) {
  if (id === "weekend") {
    const range = weekendRange(today);
    return filters.from === range.from && filters.to === range.to;
  }
  if (id === "favorites") return Boolean(filters.onlyFavorites);
  return filters.venta === id;
}

export const filtersToChips = (filters, today) => CHIPS.filter((id) => chipActive(id, filters, today));

/** Filters after pressing the chip: on if it was off, off if it was on (the other filters stay). */
export function chipToFilters(id, filters, today, force = null) {
  const on = force ?? !chipActive(id, filters, today);
  const next = { ...filters };
  if (id === "weekend") {
    if (on) Object.assign(next, weekendRange(today));
    else { delete next.from; delete next.to; }
  } else if (id === "favorites") {
    if (on) next.onlyFavorites = true; else delete next.onlyFavorites;
  } else if (on) next.venta = id; // replaces any other sale chip
  else delete next.venta;
  return next;
}

/** Concerts each chip would show on top of the other active filters. */
export function chipCounts(concerts, filters, { today = todayInMadrid(), now = new Date(), favs = [] } = {}) {
  return Object.fromEntries(CHIPS.map((id) => [id, filterConcerts(concerts, chipToFilters(id, filters, today, true), favs, now).length]));
}

/** Number shown in "Filters (N)": what the panel and the quick chips can set (dates have their own button). */
export const activeFilterCount = (f) => [f.city, f.near, f.onlyFavorites, f.hideFestivals, f.venta].filter(Boolean).length;

/** Row of toggle buttons; a chip at 0 is disabled unless it is active (so it can be removed). */
export function renderQuickChips({ filters, concerts, update, now = new Date() }) {
  const today = todayInMadrid(now);
  const counts = chipCounts(concerts, filters, { today, now, favs: favorites.list() });
  const group = document.createElement("div");
  group.className = "style-chips quick-chips";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", t("quickFiltersLabel"));
  for (const id of CHIPS) {
    const active = chipActive(id, filters, today);
    const chip = document.createElement("button");
    chip.type = "button";
    chip.id = `chip-${id}`;
    chip.className = "chip tint-default";
    chip.dataset.chip = id;
    chip.setAttribute("aria-pressed", String(active));
    chip.textContent = `${t(LABELS[id])} (${counts[id]})`;
    chip.disabled = counts[id] === 0 && !active;
    chip.addEventListener("click", () => update(chipToFilters(id, filters, today), chip.id));
    group.append(chip);
  }
  return group;
}
