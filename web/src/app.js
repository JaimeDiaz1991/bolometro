// Page flow: "loading" -> API -> listing, or an error with retry.
import { fetchConcerts } from "./api.js";
import { NO_FILTERS, readFilters, writeFilters } from "./filters.js";
import { currentLanguage } from "./i18n.js";
import { renderError, renderList, renderLoading } from "./render.js";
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

/** Repaints the container's current state (listing or error) with the active language. */
export function refresh(container) {
  redraws.get(container)?.();
}

/**
 * Paints the listing in `container`. With `focus: true` (on retry) it moves focus to the container when
 * done, so screen readers do not lose it when the button disappears; on the initial load it does not.
 */
const hashListeners = new WeakSet();

export async function loadAndRender(container, fetcher = fetchConcerts, { focus = false } = {}) {
  container.setAttribute("aria-busy", "true");
  if (!hashListeners.has(container)) {
    hashListeners.add(container);
    window.addEventListener("hashchange", () => highlightFromHash(container));
  }
  redraws.set(container, () => renderLoading(container));
  refresh(container);
  try {
    const data = await fetcher();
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
    redraws.set(container, () => renderList(container, toViewModel(data, currentLanguage()), state, { onFilters }));
    // Back/forward or an edited URL: read the filters again
    window.addEventListener("popstate", () => {
      state.filters = readFilters(location.search);
      delete state.month;
      refresh(container);
    }, { once: false });
  } catch (error) {
    console.error(error);
    redraws.set(container, () =>
      renderError(container, () => loadAndRender(container, fetcher, { focus: true })));
  } finally {
    refresh(container);
    highlightFromHash(container); // only on the first paint and on hashchange, not on every repaint
    container.setAttribute("aria-busy", "false");
    if (focus) {
      if (!container.hasAttribute("tabindex")) container.setAttribute("tabindex", "-1");
      container.focus();
    }
  }
}
