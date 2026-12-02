// Page flow: "loading" -> API -> listing, or an error with retry.
import { fetchConcerts } from "./api.js";
import { currentLanguage } from "./i18n.js";
import { renderError, renderList, renderLoading } from "./render.js";
import { toViewModel } from "./view.js";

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
export async function loadAndRender(container, fetcher = fetchConcerts, { focus = false } = {}) {
  container.setAttribute("aria-busy", "true");
  redraws.set(container, () => renderLoading(container));
  refresh(container);
  try {
    const data = await fetcher();
    // A new load starts with a fresh calendar (month chosen from the data)
    const state = {}; // { month, selectedDate }: survives language changes
    redraws.set(container, () => renderList(container, toViewModel(data, currentLanguage()), state));
  } catch (error) {
    console.error(error);
    redraws.set(container, () =>
      renderError(container, () => loadAndRender(container, fetcher, { focus: true })));
  } finally {
    refresh(container);
    container.setAttribute("aria-busy", "false");
    if (focus) {
      if (!container.hasAttribute("tabindex")) container.setAttribute("tabindex", "-1");
      container.focus();
    }
  }
}
