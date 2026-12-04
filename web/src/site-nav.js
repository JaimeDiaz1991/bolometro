// Marks aria-current="page" in the main nav according to the route and keeps its links in the page language.
// Only the exact page counts: band, style, 404 and metrics routes mark nothing.
import { localHref } from "./i18n.js";
import { stripLangPrefix } from "./shared/paths.js";

const CURRENT_HREF = { home: "/", favorites: "/favorites", accessibility: "/accesibilidad", privacy: "/privacidad" };

/** Rewrites the internal links of `root` with the current language prefix (BOLO-72). */
export function localizeLinks(root) {
  for (const a of root?.querySelectorAll("a[data-link]") ?? []) {
    a.dataset.path ??= stripLangPrefix(a.getAttribute("href")).path;
    a.setAttribute("href", localHref(a.dataset.path));
  }
}

export function markCurrentNav(nav, route) {
  if (!nav) return;
  localizeLinks(nav);
  const href = CURRENT_HREF[route.name];
  for (const a of nav.querySelectorAll("a")) {
    const path = a.dataset.path ?? stripLangPrefix(a.getAttribute("href")).path;
    if (href && path === href) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
}
