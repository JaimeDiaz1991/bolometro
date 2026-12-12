// Minimal History API router. The route is the pathname; filters and anchor stay in search and hash.
import { withTransition } from "./view-transition.js";
import { ACCESSIBILITY_PATH, CONCERT_SEGMENT, DESIGN_PATH, PRIVACY_PATH, stripLangPrefix, SUGGEST_PATH } from "./shared/paths.ts";

/** pathname -> { name: "home" | "tickets" | "favorites" | "metrics" | "accessibility" | "privacy" } | { name: "band"|"style"|"concert"|"festival", slug } | { name: "notfound" } */
export function parseRoute(pathname) {
  // The /en prefix (English version) changes the language, not the route
  const path = stripLangPrefix(pathname).path.replace(/\/+$/, "");
  if (path === "") return { name: "home" };
  if (path === "/favorites") return { name: "favorites" };
  if (path === "/entradas") return { name: "tickets" };
  if (path === "/metrics") return { name: "metrics" };
  if (path === ACCESSIBILITY_PATH) return { name: "accessibility" };
  if (path === DESIGN_PATH) return { name: "design" };
  if (path === SUGGEST_PATH) return { name: "suggest" };
  if (path === PRIVACY_PATH) return { name: "privacy" };
  const match = path.match(new RegExp(`^/(bands|styles|festivals|${CONCERT_SEGMENT})/([^/]+)$`));
  if (!match) return { name: "notfound" };
  let slug;
  try {
    slug = decodeURIComponent(match[2]);
  } catch {
    return { name: "notfound" };
  }
  return { name: { bands: "band", styles: "style", festivals: "festival", [CONCERT_SEGMENT]: "concert" }[match[1]], slug };
}

let listener = null;

/** Origin of a concert page (agenda with its filters): only internal paths, otherwise "/". */
export function originOf(state) {
  const origin = state?.origin;
  return typeof origin === "string" && origin.startsWith("/") && !origin.startsWith("//") && !origin.includes("\\") ? origin : "/";
}

/** { scrollY, focusId } saved in a history entry, or null. */
export function restoreFrom(state) {
  if (!state || typeof state.scrollY !== "number" || !Number.isFinite(state.scrollY)) return null;
  return { scrollY: state.scrollY, focusId: typeof state.focusId === "string" ? state.focusId : null };
}

/** Saves scroll (and the focused row, if any) in the current entry so that "back" finds the place again. */
export function saveScroll(focusId) {
  const state = { ...history.state, scrollY: window.scrollY };
  if (focusId) state.focusId = focusId;
  else delete state.focusId; // never keep the row of an earlier save
  history.replaceState(state, "");
}

// Runs update right away (synchronous listener, as before) and always returns a promise
function syncUpdate(update) {
  try { return Promise.resolve(update()); } catch (e) { return Promise.reject(e); }
}

/** Goes to `path` (pushState) and notifies the listener. */
export function navigate(path, { from = null } = {}) {
  const origin = location.pathname + location.search; // where we come from: the concert page links back to it
  history.pushState({ origin }, "", path);
  const update = () => listener?.(parseRoute(location.pathname));
  // Same-document transition only for card clicks (`from`); language change, toast and popstate go without it
  return from ? withTransition(update, { from }) : syncUpdate(update);
}

/** Intercepts clicks on a[data-link] of the same origin and listens to popstate. Returns a stop function. */
export function startRouter(onRoute) {
  listener = onRoute;
  const onClick = (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest?.("a[data-link]");
    if (!link || (link.target && link.target !== "_self")) return;
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin) return;
    event.preventDefault();
    saveScroll(link.closest("li.concert, section.featured")?.id);
    navigate(url.pathname + url.search + url.hash, { from: link }).catch(() => {}); // no unhandledrejection
  };
  const onPop = () => {
    const restore = restoreFrom(history.state);
    if (restore) onRoute(parseRoute(location.pathname), { restore });
    else onRoute(parseRoute(location.pathname));
  };
  const onHide = () => { if (document.visibilityState !== "visible") saveScroll(); };
  const previousRestoration = history.scrollRestoration;
  history.scrollRestoration = "manual"; // we restore it ourselves once the list is painted
  document.addEventListener("click", onClick);
  window.addEventListener("popstate", onPop);
  window.addEventListener("pagehide", onHide);
  document.addEventListener("visibilitychange", onHide);
  return () => {
    history.scrollRestoration = previousRestoration;
    window.removeEventListener("pagehide", onHide);
    document.removeEventListener("visibilitychange", onHide);
    document.removeEventListener("click", onClick);
    window.removeEventListener("popstate", onPop);
    if (listener === onRoute) listener = null;
  };
}
