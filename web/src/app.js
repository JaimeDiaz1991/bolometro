// Page flow: "loading" -> API -> listing, or an error with retry.
import * as defaultApi from "./api.js";
import { fetchConcerts } from "./api.js";
import { bandsWithStyle, NO_FILTERS, readFilters, writeFilters } from "./filters.js";
import { track } from "./analytics.js";
import { favorites } from "./favorites.js";
import { paintFavorites, renderFavoritesSkeleton } from "./favorites-view.js";
import { applyHead, setHeadContext } from "./head.js";
import { renderFavoriteButton } from "./favorite-button.js";
import { currentLanguage, t } from "./i18n.js";
import { renderBandCard, renderDirectory, renderError, renderList, renderLoading, renderStaleNotice } from "./render.js";
import { highlightFromHash, uniqueAnchors } from "./share.js";
import { toViewModel } from "./view.js";

function decodeURIComponentSafe(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return "";
  }
}

const matchesFilters = (c, { city, month }) => (!city || c.city.toLowerCase() === city.toLowerCase()) && (!month || c.date.startsWith(month));

// Last thing painted in each container, to repaint it in another language without calling the API
const redraws = new WeakMap();
// Repaint of the last successful listing, to keep it if a reload fails
const lastGood = new WeakMap();

/** Repaints the container's current state (listing or error) with the active language. */
export function refresh(container) {
  redraws.get(container)?.();
}

/**
 * Paints the listing in `container`. With `focus: true` (on retry) it moves focus to the container when
 * done, so screen readers do not lose it when the button disappears; on the initial load it does not.
 */
const hashListeners = new WeakSet();
// popstate listener registered once per container; it reads the state of the latest load
const popstateStates = new WeakMap();
// Counter of loads per container: only the last launched one may paint
const loadIds = new WeakMap();

export async function loadAndRender(container, fetcher = fetchConcerts, { focus = false, onNotFound, styles, linkBands, onStyleChange, header, emptyKey } = {}) {
  const id = (loadIds.get(container) ?? 0) + 1;
  loadIds.set(container, id);
  const superseded = () => loadIds.get(container) !== id;
  container.setAttribute("aria-busy", "true");
  if (!hashListeners.has(container)) {
    hashListeners.add(container);
    window.addEventListener("hashchange", () => highlightFromHash(container));
  }
  // With previous data we keep the listing (only aria-busy); without it, a skeleton
  if (!lastGood.has(container)) {
    redraws.set(container, () => renderLoading(container));
    refresh(container);
  }
  try {
    const data = await fetcher();
    if (superseded()) return;
    // A new load starts with a fresh calendar (month chosen from the data)
    const state = { filters: readFilters(location.search) }; // { month, selectedDate, filters }: survives language changes
    // An anchored concert hidden by the URL filters: drop the filters so it is visible
    const all = toViewModel(data, currentLanguage()).concerts;
    const withOptions = () => {
      const view = toViewModel(data, currentLanguage());
      // Style filter active: city/month options come from the full list
      if (data.allConcerts) view.optionConcerts = toViewModel({ concerts: data.allConcerts }, currentLanguage()).concerts;
      return view;
    };
    const anchor = decodeURIComponentSafe(location.hash.slice(1));
    const anchored = anchor ? all[uniqueAnchors(all).indexOf(anchor)] : undefined;
    if (anchored && !matchesFilters(anchored, state.filters)) {
      state.filters = { ...NO_FILTERS };
      history.replaceState(null, "", `${location.pathname}${location.hash}`);
    }
    // The filters live in the URL (replaceState: the history is not filled with every change)
    const onFilters = (filters) => history.replaceState(null, "", `${location.pathname}${writeFilters(filters)}${location.hash}`);
    const paint = () => renderList(container, withOptions(), state, { onFilters, styles, linkBands, onStyleChange, header, emptyKey });
    lastGood.set(container, paint);
    redraws.set(container, paint);
    // Back/forward or an edited URL: read the filters again
    if (!popstateStates.has(container)) {
      window.addEventListener("popstate", () => {
        const current = popstateStates.get(container);
        current.filters = readFilters(location.search);
        delete current.month;
        refresh(container);
      });
    }
    popstateStates.set(container, state);
  } catch (error) {
    if (superseded()) return;
    // Unknown page: the caller paints its own view, never an empty listing
    if (error?.kind === "notfound" && onNotFound) {
      onNotFound();
      return;
    }
    console.error(error);
    const retry = () => loadAndRender(container, fetcher, { focus: true, styles, linkBands, onStyleChange, onNotFound, header, emptyKey });
    const previous = lastGood.get(container);
    redraws.set(container, previous
      ? () => { previous(); renderStaleNotice(container, retry); }
      : () => renderError(container, retry, error.kind));
  } finally {
    // A superseded load leaves everything to the newer one
    if (superseded()) return;
    refresh(container);
    highlightFromHash(container); // only on the first paint and on hashchange, not on every repaint
    container.setAttribute("aria-busy", "false");
    if (focus) {
      if (!container.hasAttribute("tabindex")) container.setAttribute("tabindex", "-1");
      container.focus();
    }
  }
}

// ---- Routes: each route decides what to ask the API, what to paint and which title to set ----

// Repaint of the extras block (related bands, lists of bands and styles) per container
const extrasRedraws = new WeakMap();
// Counter of route renders per listing: only the last one may paint
const routeIds = new WeakMap();
// Stops repainting the favorites page when the route changes
let stopFavorites = null;
// Name of the current band/style per language, to rebuild title and h1 when the language changes
const headNames = new WeakMap();

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const link = (href, text) => {
  const a = el("a", { href, textContent: text });
  a.dataset.link = "";
  return a;
};
const section = (title, links) => {
  if (!links.length) return null;
  return el("section", {}, el("h2", { textContent: title }), el("ul", {}, ...links.map((a) => el("li", {}, a))));
};

const styleName = (style, lang) => style.name?.[lang] ?? style.name?.es ?? style.slug;

// Styles of a related band: `/api/bands/:slug` gives {primary, secondary}; also accepts a plain list
const styleSlugs = (st) => (Array.isArray(st) ? st : [st?.primary, ...(st?.secondary ?? [])]).filter(Boolean);

function relatedSection(related, styles, lang) {
  if (!related.length) return null;
  const items = related.map((b) => {
    const li = el("li", {}, link(`/bands/${encodeURIComponent(b.slug)}`, b.name), renderFavoriteButton({ slug: b.slug, name: b.name, source: "directory" }));
    const slugs = styleSlugs(b.styles);
    if (slugs.length) {
      const names = slugs.map((slug) => link(`/styles/${encodeURIComponent(slug)}`, styleName(styles.find((s) => s.slug === slug) ?? { slug }, lang)));
      const span = el("span", { className: "band-styles" });
      names.forEach((a, i) => span.append(...(i ? [", ", a] : [a])));
      li.append(span);
    }
    return li;
  });
  return el("section", {}, el("h2", { textContent: t("relatedBands") }), el("ul", {}, ...items));
}

function paintExtras(extras, { related = [], bands = [], styles = [], directory = false, styleSlug = "" }) {
  const lang = currentLanguage();
  const styleLink = (s) => link(`/styles/${encodeURIComponent(s.slug)}`, styleName(s, lang));
  if (styleSlug) {
    // Style page: parent, direct sub-styles and bands (with descendants); unrelated styles are not listed
    const current = styles.find((s) => s.slug === styleSlug);
    const parent = styles.find((s) => s.slug === current?.parent);
    const children = styles.filter((s) => s.parent === styleSlug);
    const ofStyle = bandsWithStyle(bands, styles, styleSlug);
    extras.replaceChildren(...[
      section(t("parentStyle"), parent ? [styleLink(parent)] : []),
      section(t("subStyles"), children.map(styleLink)),
      ofStyle.length ? renderDirectory(ofStyle, styles, t("bandsOfStyle")) : null,
      el("p", {}, link("/", t("backHome"))),
    ].filter(Boolean));
    return;
  }
  const wanted = directory ? readFilters(location.search).style : "";
  const style = styles.some((s) => s.slug === wanted) ? wanted : "";
  extras.replaceChildren(...[
    directory && bands.length ? renderDirectory(bandsWithStyle(bands, styles, style), styles) : null,
    relatedSection(related, styles, lang),
    section(t("stylesHeading"), styles.map(styleLink)),
  ].filter(Boolean));
}

function paintNotFound(container, route) {
  container.replaceChildren(
    el("p", { className: "empty", textContent: t(route?.name === "band" ? "bandNotFoundText" : "notFoundText") }),
    link("/", t("backHome")),
  );
}

function applyRouteHead(listing, route) {
  const names = headNames.get(listing);
  setHeadContext({ route, name: names?.[currentLanguage()] ?? names?.es ?? "" });
  applyHead();
}

/** Repaints everything of the current route (listing, extras, title and h1) after a language change. */
export function refreshRoute(containers) {
  refresh(containers.listing);
  extrasRedraws.get(containers.extras)?.();
  const route = headNames.get(containers.listing)?.route;
  if (route) applyRouteHead(containers.listing, route);
}

/**
 * Paints a route: "home", "band", "style" or "notfound". `api` can be replaced in tests.
 * With `focus: true` (navigation by link) the focus moves to the <h1>.
 */
export async function renderRoute({ listing, extras }, route, api = defaultApi, { focus = false } = {}) {
  const id = (routeIds.get(listing) ?? 0) + 1;
  routeIds.set(listing, id);
  const superseded = () => routeIds.get(listing) !== id;
  // A new route starts without the previous listing (so a failure does not show data of another page)
  lastGood.delete(listing);
  stopFavorites?.();
  stopFavorites = null;
  extras.replaceChildren();
  extrasRedraws.delete(extras);

  const finish = () => {
    if (focus) {
      const h1 = document.querySelector("h1");
      if (h1) {
        if (!h1.hasAttribute("tabindex")) h1.setAttribute("tabindex", "-1");
        h1.focus();
      }
    }
  };
  const showNotFound = () => {
    headNames.set(listing, { route: { name: "notfound" } });
    redraws.set(listing, () => paintNotFound(listing, route));
    listing.setAttribute("aria-busy", "false");
    refresh(listing);
    applyRouteHead(listing, { name: "notfound" });
    finish();
  };
  if (route.name === "notfound") return showNotFound();
  if (route.name === "favorites") return renderFavoritesRoute();

  // Favorites page: /api/bands?ids= (names and next concert) and /api/concerts?bandIds= for the listing.
  // The page repaints without network when the list shrinks; if it grows (e.g. from another tab) it asks again.
  async function renderFavoritesRoute() {
    listing.setAttribute("aria-busy", "true");
    redraws.set(listing, () => renderFavoritesSkeleton(listing));
    refresh(listing);
    let bands = null;
    let data = null;
    let known = new Set(); // slugs whose data is already loaded
    let haveAll = false; // `bands` is the full directory (suggestions for the empty state)
    let loads = 0;
    let timer = null;
    const state = { filters: { ...NO_FILTERS } };
    const paint = () => paintFavorites(listing, { bands, data, state });

    // Returns "ok", "stale" (a newer load or route took over) or the error
    async function load() {
      const slugs = favorites.list();
      const mine = ++loads;
      const [b, c] = await Promise.allSettled(slugs.length
        ? [api.fetchBands({ ids: slugs }), api.fetchConcerts({ bandIds: slugs })]
        : [api.fetchBands(), Promise.resolve(null)]);
      if (superseded() || mine !== loads) return "stale";
      const failed = [b, c].find((r) => r.status === "rejected");
      // With favorites a failure is an error; without them, suggestions are optional
      if (failed && slugs.length) return failed.reason ?? new Error("load failed");
      bands = b.status === "fulfilled" ? b.value.bands ?? [] : null;
      data = c.status === "fulfilled" ? c.value : null;
      haveAll = slugs.length === 0;
      known = new Set(slugs);
      // Unknown slugs (notFound) leave the store; a failed request never removes anything
      const gone = [...(b.value?.notFound ?? []), ...(c.value?.notFound ?? [])];
      if (gone.length) { gone.forEach((g) => known.delete(g)); favorites.removeMany(gone); }
      return "ok";
    }

    const result = await load();
    if (result === "stale") return;
    if (result !== "ok") {
      console.error(result);
      redraws.set(listing, () => renderError(listing, () => renderRoute({ listing, extras }, route, api, { focus: true }), result?.kind));
    } else {
      redraws.set(listing, paint);
      const needsData = () => { const l = favorites.list(); return l.length ? l.some((s) => !known.has(s)) : !haveAll; };
      const unsubscribe = favorites.subscribe(() => {
        paint();
        if (needsData()) {
          clearTimeout(timer);
          timer = setTimeout(async () => { if (await load() === "ok") paint(); }, 150);
          return;
        }
        const focusable = listing.querySelector("#favorites-heading, #favorites-empty");
        focusable?.setAttribute("tabindex", "-1");
        focusable?.focus();
      });
      stopFavorites = () => { unsubscribe(); clearTimeout(timer); loads++; };
      track("favorites_view");
    }
    headNames.set(listing, { route });
    refresh(listing);
    applyRouteHead(listing, route);
    listing.setAttribute("aria-busy", "false");
    finish();
  }

  let missing = false;
  const names = { route };
  let extrasData = {};
  let bandCard = null;
  const fetcher = async () => {
    try {
      if (route.name === "band") {
        const [data, styles] = await Promise.all([api.fetchBand(route.slug), api.fetchStyles().catch(() => null)]);
        names.es = names.en = data.name;
        extrasData = { related: data.related ?? [], styles: styles?.styles ?? [] };
        // Secondary: without the styles list the card shows slugs
        bandCard = { band: data, styles: styles?.styles ?? null };
        return data;
      }
      if (route.name === "style") {
        const [{ styles }, bands] = await Promise.all([api.fetchStyles(), api.fetchBands().catch(() => null)]);
        const style = styles.find((s) => s.slug === route.slug);
        if (!style) throw Object.assign(new Error("unknown style"), { kind: "notfound" });
        for (const lang of ["es", "en"]) names[lang] = styleName(style, lang);
        extrasData = { styles, bands: bands?.bands ?? [], styleSlug: route.slug };
        return await api.fetchConcerts({ style: route.slug });
      }
      // Extras are secondary: if they fail, the listing is still shown
      const [bands, styles] = await Promise.all([api.fetchBands(), api.fetchStyles()].map((p) => p.catch(() => null)));
      extrasData = { bands: bands?.bands ?? [], styles: styles?.styles ?? [], directory: true };
      loadOptions.styles?.splice(0, Infinity, ...extrasData.styles); // the select reads this same array
      // Unknown styles (or no styles list) are ignored
      const wanted = readFilters(location.search).style;
      const style = extrasData.styles.some((s) => s.slug === wanted) ? wanted : "";
      // Only-saved filter: the server filters by bandIds (an empty list makes no request)
      if (readFilters(location.search).onlyFavorites) {
        const bandIds = favorites.list();
        if (bandIds.length === 0) return { concerts: [], notFound: [] };
        const data = await api.fetchConcerts({ bandIds, ...(style ? { style } : {}) });
        if (data.notFound?.length) favorites.removeMany(data.notFound);
        return data;
      }
      if (!style) return await api.fetchConcerts();
      const [data, all] = await Promise.all([api.fetchConcerts({ style }), api.fetchConcerts()]);
      return { ...data, allConcerts: all.concerts };
    } catch (error) {
      if (error?.kind === "notfound") missing = true;
      throw error;
    }
  };
  // On notfound, loadAndRender calls showNotFound before painting, so no empty listing flashes
  const home = route.name === "home";
  // Changing the style reloads the list (the server filters), repaints the directory and returns the focus
  let wasFav = readFilters(location.search).onlyFavorites ?? false;
  const onStyleChange = async (filters) => {
    const favToggled = Boolean(filters?.onlyFavorites) !== Boolean(wasFav);
    wasFav = Boolean(filters?.onlyFavorites);
    await loadAndRender(listing, fetcher, loadOptions);
    if (routeIds.get(listing) !== id) return;
    extrasRedraws.get(extras)?.();
    listing.querySelector(favToggled ? "#filter-fav" : "#filter-style")?.focus();
  };
  const loadOptions = { onNotFound: showNotFound, linkBands: route.name !== "band" };
  if (route.name === "band") {
    loadOptions.header = () => renderBandCard(bandCard.band, bandCard.styles);
    loadOptions.emptyKey = "noConcertsBand";
  }
  if (route.name === "style") loadOptions.emptyKey = "noConcertsStyleOnly";
  if (home) {
    loadOptions.onStyleChange = onStyleChange;
    loadOptions.styles = [];
    // With the filter on, a change in the list (other tab, removal) reloads from the API
    let favTimer = null;
    const unsubscribe = favorites.subscribe(() => {
      if (!readFilters(location.search).onlyFavorites) return;
      clearTimeout(favTimer);
      favTimer = setTimeout(() => { if (!superseded()) loadAndRender(listing, fetcher, loadOptions); }, 150);
    });
    stopFavorites = () => { unsubscribe(); clearTimeout(favTimer); };
  }
  await loadAndRender(listing, fetcher, loadOptions);
  if (superseded()) return;
  if (missing) return;
  if (!lastGood.has(listing)) return; // load failed: the error view with retry stays
  headNames.set(listing, names);
  applyRouteHead(listing, route);
  const redrawExtras = () => paintExtras(extras, extrasData);
  extrasRedraws.set(extras, redrawExtras);
  redrawExtras();
  finish();
}
