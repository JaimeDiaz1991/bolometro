// Title and <meta> tags per route and language. The context is kept to repaint when the language changes.
import { currentLanguage, localHref, t } from "./i18n.js";
import { ACCESSIBILITY_PATH, concertPath, DESIGN_PATH, localizePath, PRIVACY_PATH, RUMORS_PATH, SUGGEST_PATH } from "./shared/paths.ts";
import { SITE_ORIGIN } from "./site.js";
let context = { route: { name: "home" }, name: "" };

/** `name`: band or style name already in the right language (the style one is resolved by the caller). */
export function setHeadContext(next) {
  context = { route: next.route, name: next.name ?? "" };
}

export const pathOf = (route) =>
  route.name === "band" ? `/bands/${encodeURIComponent(route.slug)}` : route.name === "style" ? `/styles/${encodeURIComponent(route.slug)}`
    : route.name === "festival" ? `/festivals/${encodeURIComponent(route.slug)}`
    : route.name === "concert" ? concertPath(route.slug)
    : route.name === "favorites" ? "/favorites" : route.name === "tickets" ? "/entradas" : route.name === "rumors" ? RUMORS_PATH : route.name === "metrics" ? "/metrics" : route.name === "accessibility" ? ACCESSIBILITY_PATH : route.name === "privacy" ? PRIVACY_PATH : route.name === "suggest" ? SUGGEST_PATH : route.name === "design" ? DESIGN_PATH : "/";

/** hreflang of indexable pages: es, en and x-default (the Spanish version). Same order as the Worker. */
export const alternatesOf = (route) => [
  { hreflang: "es", href: SITE_ORIGIN + localizePath(pathOf(route), "es") },
  { hreflang: "en", href: SITE_ORIGIN + localizePath(pathOf(route), "en") },
  { hreflang: "x-default", href: SITE_ORIGIN + pathOf(route) },
];

function texts({ route, name }) {
  if (route.name === "band") return { title: t("bandTitle", { band: name }), heading: t("bandHeading", { band: name }), description: t("bandDescription", { band: name }) };
  if (route.name === "style") return { title: t("styleTitle", { style: name }), heading: t("styleHeading", { style: name }), description: t("styleDescription", { style: name }) };
  if (route.name === "festival") return { title: t("festivalTitle", { festival: name }), heading: name, description: t("festivalDescription", { festival: name }) };
  if (route.name === "concert") return { title: t("concertTitle", { name }), heading: name, description: t("concertDescription", { name }) };
  if (route.name === "favorites") return { title: t("favoritesTitle"), heading: t("favoritesHeading"), description: t("favoritesDescription") };
  if (route.name === "tickets") return { title: t("ticketsTitle"), heading: t("ticketsHeading"), description: t("ticketsDescription") };
  if (route.name === "rumors") return { title: t("rumorsTitle"), heading: t("rumorsHeading"), description: t("rumorsDescription") };
  if (route.name === "metrics") return { title: t("metricsTitle"), heading: t("metricsHeading"), description: t("metricsDescription") };
  if (route.name === "accessibility") return { title: t("accessibilityTitle"), heading: t("accessibilityHeading"), description: t("accessibilityDescription") };
  if (route.name === "privacy") return { title: t("privacyTitle"), heading: t("privacyHeading"), description: t("privacyDescription") };
  if (route.name === "suggest") return { title: t("suggestTitle"), heading: t("suggestHeading"), description: t("suggestDescription") };
  if (route.name === "design") return { title: t("designTitle"), heading: t("designHeading"), description: t("designDescription") };
  if (route.name === "notfound") return { title: t("notFoundTitle"), heading: t("notFoundHeading"), description: t("metaDescription") };
  return { title: t("pageTitle"), heading: t("heading"), description: t("metaDescription") };
}

const setContent = (selector, value) => document.head.querySelector(selector)?.setAttribute("content", value);

/** Applies the current context to document.title, metas, canonical and the h1 text. */
export function applyHead() {
  const { title, heading, description } = texts(context);
  const url = SITE_ORIGIN + localHref(pathOf(context.route));
  document.title = title;
  setContent('meta[name="description"]', description);
  setContent('meta[property="og:title"]', title);
  setContent('meta[property="og:description"]', description);
  setContent('meta[property="og:url"]', url);
  setContent('meta[name="twitter:title"]', title);
  setContent('meta[name="twitter:description"]', description);
  document.head.querySelector('link[rel="canonical"]')?.setAttribute("href", url);
  // /favorites and /metrics are not indexable. The meta is removed on every other route.
  const robots = document.head.querySelector('meta[name="robots"][data-favorites]');
  const noindex = context.route.name === "favorites" || context.route.name === "metrics" || context.route.name === "suggest" || context.route.name === "design";
  if (noindex && !robots) {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex";
    meta.dataset.favorites = "";
    document.head.append(meta);
  } else if (!noindex) robots?.remove();
  // hreflang: once per language, none on noindex pages or the 404
  for (const link of document.head.querySelectorAll('link[rel="alternate"][hreflang]')) link.remove();
  if (!noindex && context.route.name !== "notfound") {
    for (const { hreflang, href } of alternatesOf(context.route)) {
      const link = document.createElement("link");
      link.rel = "alternate";
      link.hreflang = hreflang;
      link.href = href;
      document.head.append(link);
    }
  }
  setContent('meta[property="og:locale"]', currentLanguage() === "en" ? "en_GB" : "es_ES");
  const h1 = document.querySelector('[data-i18n="heading"]');
  if (h1) h1.textContent = heading;
}
