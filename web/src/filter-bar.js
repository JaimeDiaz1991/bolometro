// Sticky search bar, "Filters" panel, style chips and active filter tags (BOLO-110). The URL and the filtering stay in filters.js.
import { datesText, renderDateFilter, restoreDatesScroll, withRange } from "./date-picker.js";
import { favorites } from "./favorites.js";
import { DEFAULT_RADIUS, RADIUS_OPTIONS, requestPosition, setUserPosition } from "./nearby.js";
import { renderSearchBox } from "./search-box.js";
import { navigate } from "./router.js";
import { filterConcerts, hasFestivals, hasFilters, NO_FILTERS, writeFilters } from "./filters.js";
import { track } from "./analytics.js";
import { currentLanguage, t } from "./i18n.js";
import { initSheet, openSheet, closeSheet } from "./native-ui.js";
import { styleTint } from "./style-tint.js";

function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children); // strings are inserted as text nodes
  return node;
}

function selectField(id, labelText, allText, values, selected, labelOf, onChange, disabledOf = () => "") {
  const select = el("select", { id, name: id });
  select.append(el("option", { value: "" }, allText));
  for (const value of values) {
    const option = el("option", { value }, labelOf(value));
    const why = value === selected ? "" : disabledOf(value);
    if (why) {
      option.disabled = true;
      option.setAttribute("aria-label", `${labelOf(value).replace(/ \(\d+\)$/, "")}, ${why}`);
    }
    if (value === selected) option.selected = true;
    select.append(option);
  }
  select.value = selected;
  select.addEventListener("change", () => onChange(select.value));
  return el("div", { class: "filter" }, el("label", { for: id }, labelText), select);
}

// "Include festivals" checkbox (BOLO-80): unchecked = ?festivals=0
function festivalsToggle(filters, update) {
  const input = el("input", { type: "checkbox", id: "filter-festivals", name: "filter-festivals" });
  input.checked = !filters.hideFestivals;
  input.addEventListener("change", () => {
    const next = { ...filters, hideFestivals: !input.checked };
    if (!next.hideFestivals) delete next.hideFestivals;
    update(next, "filter-festivals");
  });
  return el("label", { class: "filter filter-festivals", for: "filter-festivals" }, input, " ", t("filterFestivals"));
}

// "Only favorites" toggle; disabled (but still usable to switch off) when there are no favorites.
// The explanation lives in a hidden element referenced by aria-describedby, so the accessible name stays "Only favorites".
const FAV_HINT_ID = "filter-fav-hint";

function paintFavoritesFilter(button) {
  const total = favorites.list().length;
  const none = total === 0;
  button.textContent = `${t("onlyFavorites")} (${total})`;
  const active = button.getAttribute("aria-pressed") === "true";
  button.disabled = none && !active;
  if (none) button.setAttribute("aria-describedby", FAV_HINT_ID);
  else button.removeAttribute("aria-describedby");
}

// One global listener (as in favorite-button.js): repaints the toggle when favorites change, no cleanup needed
favorites.subscribe(() => document.querySelectorAll("#filter-fav").forEach(paintFavoritesFilter));

function favoritesFilterButton(filters, update) {
  const active = Boolean(filters.onlyFavorites);
  const button = el("button", { type: "button", id: "filter-fav", class: "filter-fav", "aria-pressed": String(active) });
  const hint = el("span", { id: FAV_HINT_ID, hidden: "" }, t("noFavoritesFilter"));
  button.addEventListener("click", () => {
    const next = { ...filters, onlyFavorites: !active };
    if (!next.onlyFavorites) delete next.onlyFavorites;
    track("favorites_filter_toggle");
    update(next, "filter-fav");
  });
  paintFavoritesFilter(button);
  return [button, hint]; // the hint stays hidden: aria-describedby still reads it
}

// "Near me" (BOLO-74): origin city or geolocation (on click only), and radius. `state.nearStatus` keeps the last error across repaints
const NEAR_GEO = "__geo";
const kilometers = (km) => new Intl.NumberFormat(currentLanguage(), { style: "unit", unit: "kilometer" }).format(km);
const NEAR_ERRORS = { denied: "nearDenied", unsupported: "nearUnsupported", timeout: "nearTimeout", unavailable: "nearUnavailable" };

function nearControls(options, filters, update, state) {
  const near = filters.near;
  const radius = near?.radius ?? DEFAULT_RADIUS;
  const origin = selectField("filter-near", t("nearLabel"), t("nearNone"), [...(near?.geo ? [NEAR_GEO] : []), ...(options.places ?? [])],
    near?.geo ? NEAR_GEO : near?.city ?? "", (v) => (v === NEAR_GEO ? t("nearGeo") : v),
    (value) => {
      state.nearStatus = null;
      const { near: _old, ...rest } = filters;
      update(value ? { ...rest, near: value === NEAR_GEO ? near : { city: value, radius } } : rest, "filter-near");
    });
  const radiusSelect = el("select", { id: "filter-radius", name: "filter-radius" });
  for (const km of RADIUS_OPTIONS) radiusSelect.append(el("option", { value: String(km) }, kilometers(km)));
  radiusSelect.value = String(radius);
  radiusSelect.disabled = !near;
  radiusSelect.addEventListener("change", () => update({ ...filters, near: { ...near, radius: Number(radiusSelect.value) } }, "filter-radius"));
  const locate = el("button", { type: "button", id: "near-me", class: "near-me" }, t("nearUseLocation"));
  locate.addEventListener("click", () => {
    // The position stays in memory (nearby.js): it is not stored, written to the URL or sent anywhere
    requestPosition(globalThis.navigator?.geolocation, (point) => {
      setUserPosition(point);
      state.nearStatus = null;
      update({ ...filters, near: { geo: true, radius } }, "near-me");
    }, (kind) => {
      state.nearStatus = NEAR_ERRORS[kind];
      update(filters, "near-me");
    });
  });
  const message = state.nearStatus ? t(state.nearStatus) : near?.geo ? t("nearUsing") : "";
  const status = el("p", { class: "near-status", role: "status" }, message);
  return [origin, el("div", { class: "filter" }, el("label", { for: "filter-radius" }, t("nearRadius")), radiusSelect), locate, status];
}

// "List | Map" switch: two buttons with aria-pressed (the list always stays as the accessible alternative)
export function viewToggle(filters, update) {
  const button = (view, key) => {
    const b = el("button", { type: "button", class: "view-option", "aria-pressed": String((filters.view === "map") === (view === "map")) }, t(key));
    b.addEventListener("click", () => {
      const { view: _old, ...rest } = filters;
      update(view === "map" ? { ...rest, view } : rest, `view-${view}`);
    });
    b.id = `view-${view}`;
    return b;
  };
  return el("div", { class: "view-toggle", role: "group", "aria-label": t("viewLabel") }, button("list", "viewList"), button("map", "viewMap"));
}

function button(attributes, text, onClick) {
  const b = el("button", { type: "button", ...attributes }, text);
  if (onClick) b.addEventListener("click", onClick);
  return b;
}

const cityLabel = (options, city) => (options?.metro?.includes(city) ? t("metroArea", { area: city }) : city);

// City as a group of toggle buttons; "" = all cities
function cityGroup(options, filters, update) {
  const option = (city, label) => button({ class: "city-option", "data-city": city, "aria-pressed": String(filters.city === city) },
    label, () => update({ ...filters, city }, `city:${city}`));
  return el("div", { id: "filter-city", class: "city-group", role: "group", "aria-labelledby": "filter-city-label" },
    el("span", { id: "filter-city-label", class: "city-label" }, t("filterCity")),
    option("", t("allCities")),
    ...options.cities.map((c) => option(c, cityLabel(options, c))));
}

// Wide screens: non modal panel under the bar. Narrow ones: modal bottom sheet
const isWide = () => globalThis.matchMedia?.("(min-width: 48rem)")?.matches === true;

function openPanel(dialog) {
  if (isWide()) {
    dialog.setAttribute("data-anchored", "");
    if (typeof dialog.show === "function") dialog.show();
    else dialog.setAttribute("open", "");
  } else openSheet(dialog);
  dialog.parentElement.querySelector(`[aria-controls="${dialog.id}"]`).setAttribute("aria-expanded", "true");
}

// The anchored panel is not modal: Escape and outside clicks are handled here (one global listener each).
// Capture phase: the target is still in the DOM, before a click inside the panel repaints it.
const anchoredPanel = () => document.querySelector(".filters-sheet[data-anchored][open]");
document.addEventListener("click", (event) => {
  const dialog = anchoredPanel();
  if (dialog && !dialog.contains(event.target) && !event.target.closest?.(`[aria-controls="${dialog.id}"]`)) closeSheet(dialog);
}, true);
document.addEventListener("keydown", (event) => {
  const dialog = anchoredPanel();
  if (dialog && event.key === "Escape") closeSheet(dialog);
});

/** After a repaint, opens the new panel again (without repeating the entry animation). */
export function restorePanel(container, state) {
  const dialog = state.panelOpen && container.querySelector(`#${state.panelOpen}-panel`);
  if (!dialog) return;
  dialog.classList.add("no-anim");
  openPanel(dialog);
  if (state.panelOpen === "dates") restoreDatesScroll(dialog, state);
}

// Open/close behaviour shared by the "Filters" and "Dates" sheets (`name` is the id prefix)
function wirePanel(name, toggle, dialog, state) {
  initSheet(dialog);
  dialog.append(sheetStatus()); // in place before any announcement inside the modal sheet
  dialog.addEventListener("close", () => {
    if (!dialog.isConnected) return;
    // The close event is asynchronous: the other panel may already be the open one
    if (state.panelOpen === name) state.panelOpen = false;
    dialog.removeAttribute("data-anchored");
    dialog.classList.remove("no-anim");
    toggle.setAttribute("aria-expanded", "false");
    // Do not steal the focus from something outside the panel that was just clicked
    if (document.activeElement === document.body || dialog.contains(document.activeElement)) toggle.focus();
  });
  toggle.addEventListener("click", () => {
    if (dialog.open) return closeSheet(dialog);
    state.panelOpen = name;
    openPanel(dialog);
    if (name === "dates") restoreDatesScroll(dialog, state);
  });
}

const activeInPanel = (f) => [f.city, f.near, f.onlyFavorites, f.hideFestivals].filter(Boolean).length;

function filtersPanel({ options, filters, update, withFavorites, concerts, state, total }) {
  const n = activeInPanel(filters);
  const toggle = button({ id: "filters-toggle", class: "filters-toggle", "aria-expanded": "false", "aria-controls": "filters-panel" },
    n ? `${t("filtersButton")} (${n})` : t("filtersButton"));
  const clear = button({ class: "clear-filters" }, t("clearFilters"), () => update({ ...NO_FILTERS }, "city:"));
  clear.disabled = !hasFilters(filters);
  const dialog = el("dialog", { id: "filters-panel", class: "sheet filters-sheet", "aria-labelledby": "filters-title" },
    el("div", { class: "sheet-handle", "aria-hidden": "true" }),
    el("div", { class: "sheet-head" }, el("h2", { id: "filters-title" }, t("filtersTitle")),
      button({ class: "sheet-close", "data-sheet-close": "" }, t("close"))),
    el("div", { class: "sheet-body" },
      cityGroup(options, filters, update),
      ...(withFavorites ? favoritesFilterButton(filters, update) : []),
      ...(withFavorites && hasFestivals(concerts) ? [festivalsToggle(filters, update)] : []),
      ...(withFavorites && options.places?.length ? nearControls(options, filters, update, state) : [])),
    el("div", { class: "sheet-footer" }, clear, button({ class: "show-results", "data-sheet-close": "" }, t("filtersShow", { count: total }))));
  wirePanel("filters", toggle, dialog, state);
  return [toggle, dialog];
}

/** Sticky bar: search box, "Dates" and "Filters" buttons, list/map switch and the panel. */
export function renderFilterBar({ options, filters, update, withFavorites, concerts, listed = concerts, state, total, withViewToggle }) {
  const searchBox = withFavorites ? [renderSearchBox({ concerts, query: filters.q ?? "",
    // Enter or choosing a result moves the focus to the list, which closes the on-screen keyboard
    onQuery: (q, { submit } = {}) => update({ ...filters, q }, submit ? "concerts" : "search-box-input"),
    onCity: (city) => update({ ...filters, city, q: "" }, "concerts"),
    onNavigate: navigate })] : [];
  const [toggle, dialog] = filtersPanel({ options, filters, update, withFavorites, concerts, state, total });
  const [datesToggle, datesDialog] = renderDateFilter({ filters, state, update, total, allConcerts: concerts,
    concerts: filterConcerts(listed, withRange(filters), favorites.list()) });
  wirePanel("dates", datesToggle, datesDialog, state);
  const form = el("form", { class: "filters", role: "search", "aria-label": t("filtersLabel") },
    ...searchBox, datesToggle, toggle, ...(withViewToggle ? [viewToggle(filters, update)] : []), datesDialog, dialog);
  form.addEventListener("submit", (event) => event.preventDefault());
  return form;
}

/** Style chips; pressing the active one removes it. */
export function renderStyleChips({ styles, styleName, filters, update }) {
  const chip = (slug, text, extra = {}) => button(
    { class: `chip ${slug ? styleTint(slug, styles) : "tint-default"}`, "data-style": slug, "aria-pressed": String(filters.style === slug), ...extra },
    text, () => update({ ...filters, style: filters.style === slug ? "" : slug }, "style-chip"));
  return el("div", { id: "filter-style", class: "style-chips", role: "group", "aria-label": t("filterStyle") },
    chip("", t("allStyles")),
    ...styles.map(({ slug, concerts }) => {
      // Without `concerts` in the API nothing is disabled
      const n = Number.isInteger(concerts) ? concerts : undefined;
      const none = n === 0 && filters.style !== slug;
      const text = n === undefined ? styleName(slug) : `${styleName(slug)} ${n}`;
      // The name starts with the visible text (WCAG 2.5.3), then the reason
      const node = chip(slug, text, none ? { "aria-label": `${text}, ${t("styleNoConcerts")}` } : {});
      node.disabled = none;
      return node;
    }));
}

// Active filters as [label, filters without it]
function activeTags(filters, styleName, options) {
  const without = (key, empty) => {
    const next = { ...filters, [key]: empty };
    if (empty === undefined) delete next[key];
    return next;
  };
  const { style, city, from, q, near, onlyFavorites, hideFestivals } = filters;
  return [
    style && ["style", styleName(style), without("style", "")],
    city && ["city", cityLabel(options, city), without("city", "")],
    from && ["dates", datesText(filters), withRange(filters)],
    q && ["q", `«${q}»`, without("q")],
    near && ["near", `${near.geo ? t("nearGeo") : near.city} · ${kilometers(near.radius)}`, without("near")],
    onlyFavorites && ["onlyFavorites", t("onlyFavorites"), without("onlyFavorites")],
    hideFestivals && ["hideFestivals", t("filterNoFestivals"), without("hideFestivals")],
  ].filter(Boolean);
}

export function renderFilterTags({ filters, styleName, update, options }) {
  return activeTags(filters, styleName, options).map(([, label, next]) => button(
    { class: "filter-tag", "aria-label": t("removeFilter", { filter: label }) }, label,
    () => update(next, "filters-toggle"))).map((b) => (b.append(" ", el("span", { "aria-hidden": "true" }, "✕")), b));
}

// One live region in <body> (shipped by index.html): it survives repaints and the reload of a style change.
// The creation below is only a fallback for documents without it (tests).
const sheetStatus = () => el("p", { class: "sheet-status visually-hidden", role: "status" });

export function announcer() {
  let node = document.getElementById("filter-announcer");
  if (!node) {
    node = el("p", { id: "filter-announcer", class: "visually-hidden", role: "status" });
    document.body.append(node);
  }
  return node;
}

/** What to announce after a change: the label of the new filter ("" when removing), null if the results do not change. */
export function changeLabel(previous, next, styleName, options) {
  if (writeFilters({ ...previous, view: "" }) === writeFilters({ ...next, view: "" })) return null;
  const before = new Map(activeTags(previous, styleName, options).map(([key, label]) => [key, label]));
  return activeTags(next, styleName, options).find(([key, label]) => before.get(key) !== label)?.[1] ?? "";
}

let sheetTimer;

export function announceCount(label, count) {
  const text = t("concertCount", { count });
  const message = label ? `${label}: ${text}` : text;
  clearTimeout(sheetTimer);
  const modal = document.querySelector(".filters-sheet[open]:not([data-anchored])");
  if (!modal) {
    announcer().textContent = message;
    return;
  }
  // A modal sheet makes <body> inert: announce inside it, once the new region is in the accessibility tree
  announcer().textContent = "";
  const region = modal.querySelector(".sheet-status");
  region.textContent = "";
  sheetTimer = setTimeout(() => { region.textContent = message; }, 100);
}
