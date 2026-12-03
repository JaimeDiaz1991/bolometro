// Page flow: "loading" -> API -> listing, or an error with retry.
import { fetchConcerts } from "./api.js";
import { NO_FILTERS, readFilters, writeFilters } from "./filters.js";
import { currentLanguage } from "./i18n.js";
import { renderError, renderList, renderLoading, renderStaleNotice } from "./render.js";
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

export async function loadAndRender(container, fetcher = fetchConcerts, { focus = false } = {}) {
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
    const anchor = decodeURIComponentSafe(location.hash.slice(1));
    const anchored = anchor ? all[uniqueAnchors(all).indexOf(anchor)] : undefined;
    if (anchored && !matchesFilters(anchored, state.filters)) {
      state.filters = { ...NO_FILTERS };
      history.replaceState(null, "", `${location.pathname}${location.hash}`);
    }
    // The filters live in the URL (replaceState: the history is not filled with every change)
    const onFilters = (filters) => history.replaceState(null, "", `${location.pathname}${writeFilters(filters)}${location.hash}`);
    const paint = () => renderList(container, toViewModel(data, currentLanguage()), state, { onFilters });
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
    console.error(error);
    const retry = () => loadAndRender(container, fetcher, { focus: true });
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
