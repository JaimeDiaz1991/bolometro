// Marks aria-current="page" in the main nav according to the route and keeps its links in the page language.
// Only the exact page counts: band, style, 404 and metrics routes mark nothing.
import { localHref, t } from "./i18n.js";
import { stripLangPrefix } from "./shared/paths.ts";

const CURRENT_HREF = { home: "/", tickets: "/entradas", rumors: "/rumores", favorites: "/favorites", accessibility: "/accesibilidad", privacy: "/privacidad" };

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

const DESTINATIONS = [
  { id: "home", path: "/", key: "navHome" },
  { id: "tickets", path: "/entradas", key: "navTickets", count: "sales-count" },
  { id: "favorites", path: "/favorites", key: "navFavorites", count: "fav-count" },
];

function node(tag, attributes = {}, ...children) {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
  el.append(...children);
  return el;
}

/**
 * BOLO-152: the single nav (BOLO-66 nav, now with 4 destinations: home, sales, favorites and search).
 * Built once; `refreshSiteNav` rewrites the texts when the language changes. The counters keep their ids.
 */
export function renderSiteNav(nav) {
  if (!nav) return;
  nav.replaceChildren();
  for (const d of DESTINATIONS) {
    const a = node("a", { href: d.path, "data-link": "", class: "nav-item", "data-nav": d.id },
      node("span", { class: `nav-icon nav-icon-${d.id}`, "aria-hidden": "true" }),
      node("span", { class: "nav-label", "data-nav-label": d.key }),
    );
    if (d.count) a.append(node("span", { id: d.count, class: "nav-count", hidden: "" }));
    nav.append(a);
  }
  const search = node("button", { type: "button", class: "nav-item", "data-nav": "search", id: "nav-search" },
    node("span", { class: "nav-icon nav-icon-search", "aria-hidden": "true" }),
    node("span", { class: "nav-label", "data-nav-label": "navSearch" }),
  );
  nav.append(search);
  nav.setAttribute("aria-label", t("navAriaLabel"));
  refreshSiteNav(nav);
}

export function refreshSiteNav(nav) {
  if (!nav) return;
  nav.setAttribute("aria-label", t("navAriaLabel"));
  for (const label of nav.querySelectorAll("[data-nav-label]")) label.textContent = t(label.dataset.navLabel);
}

/** Counter: the number is visible, the full phrase is for screen readers; hidden when 0. */
export function paintCount(el, count, phraseKey) {
  if (!el) return;
  el.hidden = !count;
  if (!count) { el.replaceChildren(); return; }
  el.replaceChildren(node("span", { "aria-hidden": "true" }, String(count)), node("span", { class: "visually-hidden" }, t(phraseKey, { count })));
}

const SEARCH_SELECTOR = '.search-box input[type="search"]';

/** Waits (MutationObserver, with a time limit) until the search input exists; resolves null if it never does. */
function waitForSearch(timeout = 1500) {
  const found = document.querySelector(SEARCH_SELECTOR);
  if (found) return Promise.resolve(found);
  return new Promise((resolve) => {
    const finish = (el) => { observer.disconnect(); clearTimeout(timer); resolve(el); };
    const observer = new MutationObserver(() => {
      const el = document.querySelector(SEARCH_SELECTOR);
      if (el) finish(el);
    });
    const timer = setTimeout(() => finish(null), timeout);
    observer.observe(document.body, { childList: true, subtree: true });
  });
}

/** Search: focuses the sticky search box; from another page, goes to the agenda (in the page language) first. */
export async function focusSearch(navigateFn, timeout) {
  if (!document.querySelector(SEARCH_SELECTOR)) await navigateFn(localHref("/"));
  const el = await waitForSearch(timeout);
  if (!el) return;
  el.scrollIntoView?.({ block: "center" });
  el.focus();
}
