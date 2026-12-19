// Page flow: "loading" -> API -> listing, or an error with retry.
import * as defaultApi from "./api.js";
import { fetchConcerts } from "./api.js";
import { bandsWithConcerts, bandsWithStyle, hasFilters, NO_FILTERS, readFilters, writeFilters } from "./filters.js";
import { overlaps } from "./date-range.js";
import { track } from "./analytics.js";
import { favorites } from "./favorites.js";
import { parseShareParam } from "./favorites-share.js";
import { applyHead, setHeadContext } from "./head.js";
import { renderFavoriteButton } from "./favorite-button.js";
import { currentLanguage, localHref, t } from "./i18n.js";
import { clearLoadAnnouncement, renderBandCard, renderConcertCard, renderDirectory, renderError, renderList, renderLoading, renderStaleNotice } from "./render.js";
import { highlightFromHash, uniqueAnchors } from "./share.js";
import { toViewModel } from "./view.js";

function decodeURIComponentSafe(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return "";
  }
}

const matchesFilters = (c, { city, from, to }) => (!city || (c.area ?? c.city).toLowerCase() === city.toLowerCase()) && (!from || !to || overlaps(c, from, to));

// Last thing painted in each container, to repaint it in another language without calling the API
const redraws = new WeakMap();
// Repaint of the last successful listing, to keep it if a reload fails
const lastGood = new WeakMap();

/** Repaints the container's current state (listing or error) with the active language. */
export function refresh(container) {
  clearLoadAnnouncement();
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

const heartKey = (button) =>
  `${button.dataset.slug} ${button.closest("li.concert")?.querySelector("time.date-block")?.getAttribute("datetime") ?? ""}`;

export async function loadAndRender(container, fetcher = fetchConcerts, { focus = false, onNotFound, styles, linkBands, onStyleChange, header, emptyKey, onVisible, featured } = {}) {
  const id = (loadIds.get(container) ?? 0) + 1;
  loadIds.set(container, id);
  const superseded = () => loadIds.get(container) !== id;
  container.setAttribute("aria-busy", "true");
  // BOLO-173: HTML rendered by the Worker; consumed once
  const ssr = container.dataset.ssr;
  delete container.dataset.ssr;
  if (!hashListeners.has(container)) {
    hashListeners.add(container);
    window.addEventListener("hashchange", () => highlightFromHash(container));
  }
  // With previous data we keep the listing (only aria-busy); without it, a skeleton
  if (!lastGood.has(container) && ssr == null) {
    redraws.set(container, () => renderLoading(container));
    refresh(container);
  }
  try {
    const data = await fetcher();
    if (superseded()) return;
    // A new load starts with a fresh calendar (month chosen from the data)
    const state = { filters: readFilters(location.search) }; // { filters, ... }: survives language changes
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
    const paint = () => {
      renderList(container, withOptions(), state, { onFilters, styles, linkBands, onStyleChange, header, emptyKey, onVisible, featured });
      // BOLO-179: saved copy (no network): say so
      if (data.offline) renderStaleNotice(container, () => loadAndRender(container, fetcher, { focus: true, styles, linkBands, onStyleChange, onNotFound, header, emptyKey, onVisible, featured }), "offlineCopy");
    };
    lastGood.set(container, paint);
    redraws.set(container, paint);
    // Back/forward or an edited URL: read the filters again
    if (!popstateStates.has(container)) {
      window.addEventListener("popstate", () => {
        const current = popstateStates.get(container);
        current.filters = readFilters(location.search);
        current.datesPending = false;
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
    const retry = () => {
      if (ssr != null) container.dataset.ssr = ssr;
      loadAndRender(container, fetcher, { focus: true, styles, linkBands, onStyleChange, onNotFound, header, emptyKey, onVisible, featured });
    };
    const previous = lastGood.get(container) ?? (ssr != null && (() => container.querySelector(".stale")?.remove()));
    redraws.set(container, previous
      ? () => { previous(); renderStaleNotice(container, retry); }
      : () => renderError(container, retry, error.kind));
  } finally {
    // A superseded load leaves everything to the newer one
    // oxlint-disable-next-line no-unsafe-finally -- intentional: the newer load owns the container
    if (superseded()) return;
    // BOLO-176: a focused heart of the server HTML keeps the focus after the SPA replaces it
    const focused = document.activeElement;
    const held = ssr != null && container.contains(focused) && focused.matches("button.fav") ? heartKey(focused) : null;
    refresh(container);
    highlightFromHash(container); // only on the first paint and on hashchange, not on every repaint
    if (held) {
      // same band and date, never another row; without it (e.g. the featured show) the listing takes the focus
      const same = [...container.querySelectorAll("button.fav")].find((b) => heartKey(b) === held);
      if (!same) container.setAttribute("tabindex", "-1");
      (same ?? container).focus({ preventScroll: true });
    }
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
  const a = el("a", { href: localHref(href), textContent: text });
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

function paintExtras(extras, { related = [], bands = [], styles = [], directory = false, styleSlug = "" }, visible = null) {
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
  // With any filter or selected day, the directory only lists the bands with concerts in the visible listing
  const ofStyle = bandsWithStyle(bands, styles, style);
  const shown = visible?.filtered ? bandsWithConcerts(ofStyle, visible.concerts) : ofStyle;
  const heading = visible?.filtered ? t("bandsHeadingFiltered") : t("bandsHeading");
  extras.replaceChildren(...[
    directory && bands.length ? renderDirectory(shown, styles, heading) : null,
    relatedSection(related, styles, lang),
  ].filter(Boolean));
}

function paintNotFound(container, route) {
  container.replaceChildren(
    el("p", { className: "empty", textContent: t(route?.name === "band" ? "bandNotFoundText" : route?.name === "concert" ? "concertNotFoundText" : route?.name === "festival" ? "festivalNotFoundText" : "notFoundText") }),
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
  if (route.name === "metrics") return renderMetricsRoute();
  if (route.name === "concert") return renderConcertRoute();
  if (route.name === "festival") return renderFestivalRoute();
  if (route.name === "accessibility") return renderAccessibilityRoute();
  if (route.name === "privacy") return renderPrivacyRoute();
  if (route.name === "suggest") return renderSuggestRoute();
  if (route.name === "tickets") return renderTicketsRoute();
  if (route.name === "rumors") return renderRumorsRoute();
  if (route.name === "design") return renderDesignRoute();

  // Concert page: one concert by slug plus a link to its band
  async function renderConcertRoute() {
    listing.setAttribute("aria-busy", "true");
    redraws.set(listing, () => renderLoading(listing));
    refresh(listing);
    try {
      const data = await api.fetchConcert(route.slug);
      if (superseded()) return;
      const label = (lng) => t("concertName", { lng, band: data.band.name, city: data.city, date: data.date });
      headNames.set(listing, { route, es: label("es"), en: label("en") });
      redraws.set(listing, () => renderConcertCard(listing, toViewModel({ concerts: [data] }, currentLanguage()).concerts[0]));
      extrasRedraws.set(extras, () => extras.replaceChildren(el("p", {}, link(`/bands/${encodeURIComponent(data.band.slug)}`, t("concertBandLink", { band: data.band.name })))));
      extrasRedraws.get(extras)();
    } catch (error) {
      if (superseded()) return;
      if (error?.kind === "notfound") return showNotFound();
      console.error(error);
      headNames.set(listing, { route });
      redraws.set(listing, () => renderError(listing, () => renderRoute({ listing, extras }, route, api, { focus: true }), error?.kind));
    }
    refresh(listing);
    applyRouteHead(listing, route);
    listing.setAttribute("aria-busy", "false");
    finish();
  }

  // Festival page: dates, pass and lineup (BOLO-80)
  async function renderFestivalRoute() {
    listing.setAttribute("aria-busy", "true");
    redraws.set(listing, () => renderLoading(listing));
    refresh(listing);
    const view = import("./festival-view.js");
    view.catch(() => {});
    try {
      const data = await api.fetchFestival(route.slug);
      const { paintFestival } = await view;
      if (superseded()) return;
      headNames.set(listing, { route, es: data.name, en: data.name });
      redraws.set(listing, () => paintFestival(listing, data, currentLanguage()));
    } catch (error) {
      if (superseded()) return;
      if (error?.kind === "notfound") return showNotFound();
      console.error(error);
      headNames.set(listing, { route });
      redraws.set(listing, () => renderError(listing, () => renderRoute({ listing, extras }, route, api, { focus: true }), error?.kind));
    }
    refresh(listing);
    applyRouteHead(listing, route);
    listing.setAttribute("aria-busy", "false");
    finish();
  }

  // Accessibility statement: static text, no API call
  async function renderAccessibilityRoute() {
    const { paintAccessibility } = await import("./accessibility-view.js");
    if (superseded()) return;
    headNames.set(listing, { route });
    redraws.set(listing, () => paintAccessibility(listing));
    refresh(listing);
    applyRouteHead(listing, route);
    listing.setAttribute("aria-busy", "false");
    finish();
  }

  // Privacy page: static text, no API call
  async function renderPrivacyRoute() {
    const { paintPrivacy } = await import("./privacy-view.js");
    if (superseded()) return;
    headNames.set(listing, { route });
    redraws.set(listing, () => paintPrivacy(listing));
    refresh(listing);
    applyRouteHead(listing, route);
    listing.setAttribute("aria-busy", "false");
    finish();
  }

  // /design: internal page with the design tokens (BOLO-92)
  async function renderDesignRoute() {
    const { paintDesign } = await import("./design-view.js");
    if (superseded()) return;
    headNames.set(listing, { route });
    redraws.set(listing, () => paintDesign(listing));
    refresh(listing);
    applyRouteHead(listing, route);
    listing.setAttribute("aria-busy", "false");
    finish();
  }

  // /entradas (BOLO-152): the sale strip alone, with no filters
  async function renderTicketsRoute() {
    listing.setAttribute("aria-busy", "true");
    redraws.set(listing, () => renderLoading(listing));
    refresh(listing);
    const view = import("./tickets-view.js");
    view.catch(() => {});
    try {
      const data = await api.fetchConcerts();
      const { paintTickets } = await view;
      if (superseded()) return;
      redraws.set(listing, () => {
        paintTickets(listing, toViewModel(data, currentLanguage()).concerts);
        // BOLO-179: saved copy (no network): say so
        if (data.offline) renderStaleNotice(listing, () => renderRoute({ listing, extras }, route, api, { focus: true }), "offlineCopy");
      });
    } catch (error) {
      if (superseded()) return;
      console.error(error);
      redraws.set(listing, () => renderError(listing, () => renderRoute({ listing, extras }, route, api, { focus: true }), error?.kind));
    }
    headNames.set(listing, { route });
    refresh(listing);
    applyRouteHead(listing, route);
    listing.setAttribute("aria-busy", "false");
    finish();
  }

  // /rumores (BOLO-190): active rumors with filters and a folded history
  async function renderRumorsRoute() {
    listing.setAttribute("aria-busy", "true");
    redraws.set(listing, () => renderLoading(listing));
    refresh(listing);
    const view = import("./rumors-view.js");
    view.catch(() => {});
    try {
      const [data, bands] = await Promise.all([api.fetchRumors(), api.fetchBands().catch(() => null)]);
      const { paintRumors } = await view;
      if (superseded()) return;
      const bandNames = new Map((bands?.bands ?? []).map((b) => [b.slug, b.name]));
      const filters = { kind: "", reliability: "" }; // kept across repaints (language change)
      const paint = (c) => paintRumors(c, data.rumors, { bandNames, filters });
      redraws.set(listing, () => paint(listing));
    } catch (error) {
      if (superseded()) return;
      console.error(error);
      redraws.set(listing, () => renderError(listing, () => renderRoute({ listing, extras }, route, api, { focus: true }), error?.kind));
    }
    headNames.set(listing, { route });
    refresh(listing);
    applyRouteHead(listing, route);
    listing.setAttribute("aria-busy", "false");
    finish();
  }

  async function renderSuggestRoute() {
    const { paintSuggest } = await import("./feedback-form.js");
    if (superseded()) return;
    headNames.set(listing, { route });
    redraws.set(listing, () => paintSuggest(listing));
    refresh(listing);
    applyRouteHead(listing, route);
    listing.setAttribute("aria-busy", "false");
    finish();
  }

  // Metrics page: one fetch of the aggregated report
  async function renderMetricsRoute() {
    listing.setAttribute("aria-busy", "true");
    redraws.set(listing, () => renderLoading(listing));
    refresh(listing);
    const view = import("./metrics-view.js");
    view.catch(() => {});
    try {
      // Vitals are an extra: if the endpoint fails, the panel just lacks that section
      const [report, vitals] = await Promise.all([api.fetchMetrics(), Promise.resolve(api.fetchVitals?.()).catch(() => null)]);
      const { paintMetrics } = await view;
      if (superseded()) return;
      redraws.set(listing, () => paintMetrics(listing, report, vitals ?? null));
    } catch (error) {
      if (superseded()) return;
      console.error(error);
      redraws.set(listing, () => renderError(listing, () => renderRoute({ listing, extras }, route, api, { focus: true }), error?.kind));
    }
    headNames.set(listing, { route });
    refresh(listing);
    applyRouteHead(listing, route);
    listing.setAttribute("aria-busy", "false");
    finish();
  }

  // Favorites page: concerts of the favorites only (bandIds), fetched again when a new favorite appears (also from another tab)
  async function renderFavoritesRoute() {
    listing.setAttribute("aria-busy", "true");
    redraws.set(listing, () => renderLoading(listing));
    refresh(listing);
    const requested = favorites.list();
    const [bandsResult, concertsResult, viewResult] = await Promise.allSettled([api.fetchBands(), api.fetchConcerts({ bandIds: requested }), import("./favorites-view.js")]);
    if (superseded()) return;
    if (concertsResult.status === "rejected" || viewResult.status === "rejected") {
      const failure = concertsResult.reason ?? viewResult.reason;
      console.error(failure);
      redraws.set(listing, () => renderError(listing, () => renderRoute({ listing, extras }, route, api, { focus: true }), failure?.kind));
    } else {
      const { paintFavorites } = viewResult.value;
      const bands = bandsResult.status === "fulfilled" ? bandsResult.value.bands ?? [] : null;
      // Only drop orphans when the list of bands really loaded
      if (bands?.length) favorites.prune(bands.map((b) => b.slug));
      // Drop the favorites the API says do not exist (never after a failed request)
      const dropMissing = (answer) => answer.notFound?.forEach((slug) => favorites.remove(slug));
      let data = concertsResult.value;
      let loaded = new Set(requested);
      let latest = 0;
      dropMissing(data);
      const state = { filters: { ...NO_FILTERS }, share: null };
      // Shared link: only existing bands are offered; nothing is saved until the user confirms
      const shared = parseShareParam(location.search);
      if (shared.length) {
        const known = bands?.length ? shared.filter((s) => bands.some((b) => b.slug === s)) : shared;
        state.share = { slugs: known, unknown: shared.length - known.length };
      }
      const paint = () => paintFavorites(listing, { bands, data, loaded, state });
      // Removing needs no request; a slug without data does. Only the newest answer wins.
      const reload = async () => {
        const slugs = favorites.list();
        if (slugs.every((slug) => loaded.has(slug))) return;
        const turn = ++latest;
        try {
          const answer = await api.fetchConcerts({ bandIds: slugs });
          if (turn !== latest || superseded()) return;
          data = answer;
          loaded = new Set(slugs);
          paint();
          dropMissing(answer);
        } catch (error) {
          console.error(error); // keep what is on screen; the next change retries
        }
      };
      redraws.set(listing, paint);
      stopFavorites = favorites.subscribe(() => {
        paint();
        listing.querySelector("#favorites-heading, #favorites-empty")?.setAttribute("tabindex", "-1");
        listing.querySelector("#favorites-heading, #favorites-empty")?.focus();
        reload();
      });
      track("favorites_view");
    }
    headNames.set(listing, { route });
    refresh(listing);
    if (listing.querySelector("#share-incoming")) listing.querySelector("#share-incoming").focus();
    applyRouteHead(listing, route);
    listing.setAttribute("aria-busy", "false");
    finish();
  }

  // the rumors block (BOLO-190): secondary, its failure never hides the band
  const rumorsOf = async (slug) => {
    try {
      const mine = (await api.fetchRumors()).rumors.filter((r) => r.band === slug && r.status === "rumor");
      return mine.length ? { mine, view: await import("./rumors-view.js") } : null; // the module loads only when there is something to show
    } catch { return null; }
  };
  const withRumors = (card, rumors) => {
    const block = rumors?.view.renderBandRumors(rumors.mine, route.slug);
    if (!block) return card;
    const frag = document.createDocumentFragment();
    frag.append(card, block);
    return frag;
  };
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
        bandCard = { band: data, styles: styles?.styles ?? null, rumors: await rumorsOf(route.slug) };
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
      if (!style) return await api.fetchConcerts();
      const [data, all] = await Promise.all([api.fetchConcerts({ style }).catch((error) => error), api.fetchConcerts()]);
      if (data instanceof Error) {
        // BOLO-179: no network, only the full agenda is saved: show it, ignoring the style
        if (!all.offline) throw data;
        return all;
      }
      return { ...data, allConcerts: all.concerts };
    } catch (error) {
      if (error?.kind === "notfound") missing = true;
      throw error;
    }
  };
  // On notfound, loadAndRender calls showNotFound before painting, so no empty listing flashes
  const home = route.name === "home";
  // Changing the style reloads the list (the server filters), repaints the directory and returns the focus
  const onStyleChange = async () => {
    await loadAndRender(listing, fetcher, loadOptions);
    if (routeIds.get(listing) !== id) return;
    extrasRedraws.get(extras)?.();
    listing.querySelector('#filter-style [aria-pressed="true"]')?.focus();
  };
  const loadOptions = { onNotFound: showNotFound, linkBands: route.name !== "band" };
  // Home: the listing reports what is visible and the directory of bands follows it
  let visible = null;
  if (home) {
    loadOptions.onVisible = (listed, state) => {
      visible = { concerts: listed, filtered: hasFilters(state.filters) };
      extrasRedraws.get(extras)?.();
    };
  }
  if (route.name === "band") {
    loadOptions.header = () => withRumors(renderBandCard(bandCard.band, bandCard.styles), bandCard.rumors);
    loadOptions.emptyKey = "noConcertsBand";
  }
  if (route.name === "style") loadOptions.emptyKey = "noConcertsStyleOnly";
  if (home) {
    loadOptions.onStyleChange = onStyleChange;
    loadOptions.featured = true;
    loadOptions.styles = [];
  }
  await loadAndRender(listing, fetcher, loadOptions);
  if (superseded()) return;
  if (missing) return;
  if (!lastGood.has(listing)) return; // load failed: the error view with retry stays
  headNames.set(listing, names);
  applyRouteHead(listing, route);
  const redrawExtras = () => paintExtras(extras, extrasData, visible);
  extrasRedraws.set(extras, redrawExtras);
  redrawExtras();
  finish();
}
