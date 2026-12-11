// SEO for crawlers that do not run JavaScript: per-page metas injected into index.html,
// sitemap.xml and robots.txt. Pure functions; data comes from the repository (the Worker knows no band).
import { SITE_ORIGIN } from "../web/src/site.js";
import { localizePath } from "../web/src/shared/paths.ts";
import en from "../web/src/locales/en.json";

// Spanish texts: same templates as web/src/locales/es.json (a test keeps them in sync)
const TEMPLATES = {
  band: {
    title: "Bol\u00f3metro \u00b7 Pr\u00f3ximos conciertos de {name}",
    description: "Fechas, ciudades, salas y entradas de los pr\u00f3ximos conciertos de {name}.",
    base: "/bands/",
  },
  style: {
    title: "Bol\u00f3metro \u00b7 Pr\u00f3ximos conciertos de {name}",
    description: "Fechas, ciudades, salas y entradas de los pr\u00f3ximos conciertos de {name}.",
    base: "/styles/",
  },
  festival: {
    title: "Bol\u00f3metro \u00b7 Cartel de {name}",
    description: "Fechas, recinto, cartel y abono de {name}.",
    base: "/festivals/",
  },
};

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

const fillEn = (text, vars) => text.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? "");
// og:locale per language
const OG_LOCALE = { es: "es_ES", en: "en_GB" };
// English texts come straight from web/src/locales/en.json (route -> [title key, description key])
const EN_KEYS = {
  favorites: ["favoritesTitle", "favoritesDescription"],
  tickets: ["ticketsTitle", "ticketsDescription"],
  accessibility: ["accessibilityTitle", "accessibilityDescription"],
  privacy: ["privacyTitle", "privacyDescription"],
  suggest: ["suggestTitle", "suggestDescription"],
  metrics: ["metricsTitle", "metricsDescription"],
  design: ["designTitle", "designDescription"],
  home: ["pageTitle", "metaDescription"],
};
// Path (unprefixed) of each route without slug
const FIXED_PATHS = { favorites: "/favorites", tickets: "/entradas", accessibility: "/accesibilidad", privacy: "/privacidad", metrics: "/metrics", suggest: "/sugerir", design: "/design", home: "/" };
const NOINDEX_ROUTES = ["favorites", "metrics", "suggest", "design"];

/** hreflang alternates of an unprefixed path: es, en and x-default (the Spanish version). */
export function alternatesFor(path) {
  return [
    { hreflang: "es", href: SITE_ORIGIN + path },
    { hreflang: "en", href: SITE_ORIGIN + localizePath(path, "en") },
    { hreflang: "x-default", href: SITE_ORIGIN + path },
  ];
}

/** { route: "band"|"style"|"concert"|"home"|..., name, slug, lang } -> { title, description, url, lang, alternates, noindex? } (plain text, not escaped).
 *  `url` is the canonical of that language (/en prefix for English). Noindex routes carry no alternates.
 *  Spanish home: no texts (index.html already has them), only url, lang and alternates. */
export function pageMeta({ route, name, slug = "", city = "", date = "", lang = "es" }) {
  const path = FIXED_PATHS[route] ?? (route === "concert" ? `/conciertos/${encodeURIComponent(slug)}` : `${TEMPLATES[route].base}${encodeURIComponent(slug)}`);
  const noindex = NOINDEX_ROUTES.includes(route);
  const base = { url: SITE_ORIGIN + localizePath(path, lang), lang, ...(noindex ? { noindex: true } : { alternates: alternatesFor(path) }) };
  if (lang === "en") {
    if (route === "concert") {
      const label = `${name} in ${city} (${date})`;
      return { ...base, title: fillEn(en.concertTitle, { name: label }), description: fillEn(en.concertDescription, { name: label }) };
    }
    const keys = EN_KEYS[route] ?? [`${route}Title`, `${route}Description`];
    const vars = { band: name, style: name, festival: name };
    return { ...base, title: fillEn(en[keys[0]], vars), description: fillEn(en[keys[1]], vars) };
  }
  if (route === "home") return base;
  if (route === "concert") {
    return { ...base, title: `Bol\u00f3metro \u00b7 ${name} en ${city} (${date})`, description: `Fecha, sala y entradas del concierto de ${name} en ${city} el ${date}.` };
  }
  if (route === "tickets") return { ...base, title: "Bol\u00f3metro \u00b7 Entradas: ventas y preventas", description: "Qu\u00e9 entradas salen a la venta o est\u00e1n en preventa esta semana y cu\u00e1les se agotan." };
  if (route === "favorites") return { ...base, title: "Bol\u00f3metro \u00b7 Mis favoritos", description: "Tus grupos favoritos y sus pr\u00f3ximos conciertos." };
  if (route === "accessibility") {
    return { ...base, title: "Bol\u00f3metro \u00b7 Declaraci\u00f3n de accesibilidad", description: "Estado de accesibilidad de Bol\u00f3metro seg\u00fan WCAG 2.2 AA, limitaciones conocidas y c\u00f3mo informar de un problema." };
  }
  if (route === "privacy") {
    return { ...base, title: "Bol\u00f3metro \u00b7 Privacidad", description: "Qu\u00e9 datos guarda Bol\u00f3metro en tu navegador y qu\u00e9 mide la anal\u00edtica an\u00f3nima de favoritos, que solo se activa si la aceptas." };
  }
  if (route === "suggest") return { ...base, title: "Bol\u00f3metro \u00b7 Sugiere un grupo", description: "Sugiere un grupo que a\u00fan no est\u00e1 en Bol\u00f3metro." };
  if (route === "design") return { ...base, title: "Bol\u00f3metro \u00b7 Design tokens", description: "P\u00e1gina interna con los design tokens de Bol\u00f3metro." };
  if (route === "metrics") return { ...base, title: "Bol\u00f3metro \u00b7 M\u00e9tricas de favoritos", description: "M\u00e9tricas agregadas y an\u00f3nimas de favoritos." };
  const tpl = TEMPLATES[route];
  const fill = (text) => text.replace("{name}", () => name);
  return { ...base, title: fill(tpl.title), description: fill(tpl.description) };
}

// Replaces the content attribute of <meta name|property="key">
function setMeta(html, key, value) {
  const re = new RegExp(`(<meta\\s[^>]*?(?:name|property)="${key}"[^>]*?\\scontent=")[^"]*(")`);
  return html.replace(re, (_, a, b) => a + escapeHtml(value) + b);
}

/** Rewrites the head of index.html. Every field is optional; `noindex` adds the robots meta once. */
export function renderHead(html, { title, description, url, noindex = false, noscript, jsonld, lang, alternates }) {
  let out = html;
  if (lang !== undefined) {
    out = out.replace(/(<html\s[^>]*?lang=")[^"]*(")/, (_, a, b) => a + escapeHtml(lang) + b);
    out = setMeta(out, "og:locale", OG_LOCALE[lang] ?? OG_LOCALE.es);
  }
  if (alternates !== undefined) {
    // Once: the previous alternates (if any) are replaced
    out = out.replace(/\s*<link\s[^>]*?rel="alternate"[^>]*?hreflang="[^"]*"[^>]*>/g, "");
    const links = alternates.map((a) => `  <link rel="alternate" hreflang="${escapeHtml(a.hreflang)}" href="${escapeHtml(a.href)}">\n`).join("");
    out = out.replace("</head>", () => `${links}</head>`);
  }
  if (noscript !== undefined) out = out.replace(/<noscript>[\s\S]*?<\/noscript>/, () => `<noscript>${noscript}</noscript>`);
  if (title !== undefined) {
    out = out.replace(/(<title[^>]*>)[^<]*(<\/title>)/, (_, a, b) => a + escapeHtml(title) + b);
    for (const key of ["og:title", "twitter:title"]) out = setMeta(out, key, title);
  }
  if (description !== undefined) {
    for (const key of ["description", "og:description", "twitter:description"]) out = setMeta(out, key, description);
  }
  if (url !== undefined) {
    out = setMeta(out, "og:url", url);
    out = out.replace(/(<link\s[^>]*?rel="canonical"[^>]*?\shref=")[^"]*(")/, (_, a, b) => a + escapeHtml(url) + b);
  }
  if (noindex && !out.includes('name="robots"')) {
    out = out.replace("</head>", '  <meta name="robots" content="noindex">\n</head>');
  }
  if (jsonld !== undefined) out = out.replace("</head>", () => `  ${jsonld}\n</head>`);
  return out;
}

/** sitemap.xml: home, bands, styles and concerts, one <url> per language with xhtml:link alternates (es, en, x-default) */
export function buildSitemap({ bands, styles, concerts = [], festivals = [] }) {
  const entry = (path, lastmod) =>
    ["es", "en"].map((lang) => {
      const links = alternatesFor(path)
        .map((a) => `    <xhtml:link rel="alternate" hreflang="${a.hreflang}" href="${escapeHtml(a.href)}"/>\n`)
        .join("");
      return `  <url>\n    <loc>${escapeHtml(SITE_ORIGIN + localizePath(path, lang))}</loc>\n${lastmod ? `    <lastmod>${lastmod}</lastmod>\n` : ""}${links}  </url>`;
    });
  const dates = bands.map((b) => b.updated_on).filter(Boolean).sort();
  const urls = [
    ...entry("/", dates.at(-1)),
    ...entry("/entradas"),
    ...entry("/accesibilidad"),
    ...entry("/privacidad"),
    ...bands.flatMap((b) => entry(`/bands/${encodeURIComponent(b.slug)}`, b.updated_on)),
    ...styles.flatMap((s) => entry(`/styles/${encodeURIComponent(s.slug)}`)),
    ...concerts.flatMap((c) => entry(`/conciertos/${encodeURIComponent(c.slug)}`, c.checked_on)),
    ...festivals.flatMap((f) => entry(`/festivals/${encodeURIComponent(f.slug)}`, f.checked_on)),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join("\n")}\n</urlset>\n`;
}

export function buildRobots() {
  return `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /ical/\nDisallow: /design\n\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`;
}

/** "2027-04-29" or, for a multi-day event, "2027-04-29 / 2027-05-01 (d\u00eda por confirmar)" when the day is unconfirmed. */
export function dateText(c, lang = "es") {
  if (!c.date_end) return c.date;
  const unconfirmed = lang === "en" ? "day to be confirmed" : "d\u00eda por confirmar";
  return `${c.date} / ${c.date_end}${c.date_confirmed === false ? ` (${unconfirmed})` : ""}`;
}

const NO_CONCERTS = { es: "No hay conciertos pr\u00f3ximos.", en: "No upcoming concerts." };

/** Static HTML (shown only without JS) for a band page: name and upcoming concerts. Every value is escaped. */
export function bandNoscript({ name, concerts, lang = "es" }) {
  const items = concerts
    .map((c) => `<li><time datetime="${escapeHtml(c.date)}">${escapeHtml(dateText(c, lang))}</time> \u00b7 ${escapeHtml(c.city ?? "")} \u00b7 ${escapeHtml(c.venue ?? "")}</li>`)
    .join("");
  const list = concerts.length ? `<ul>${items}</ul>` : `<p>${NO_CONCERTS[lang] ?? NO_CONCERTS.es}</p>`;
  return `<h2>${escapeHtml(name)}</h2>${list}`;
}

/** Plain text (shown only without JS) of a concert page. Everything escaped. */
export function concertNoscript({ band, date, date_end, date_confirmed, time, city, venue }, lang = "es") {
  const when = [dateText({ date, date_end, date_confirmed }, lang), time].filter(Boolean).join(" ");
  return `<h2>${escapeHtml(band.name)}</h2><p>${escapeHtml(when)} \u00b7 ${escapeHtml(city ?? "")} \u00b7 ${escapeHtml(venue ?? "")}</p>`;
}

export const HOME_NOSCRIPT_LIMIT = 50;
const HOME_TEXTS = {
  es: { heading: "Pr\u00f3ximos conciertos", bands: "Grupos", styles: "Estilos", empty: NO_CONCERTS.es },
  en: { heading: "Upcoming concerts", bands: "Bands", styles: "Styles", empty: NO_CONCERTS.en },
};

/** Static HTML (only without JS) for the home: upcoming concerts (max 50, band linked) and links to bands and styles. Everything escaped. */
export function homeNoscript({ concerts, bands = [], styles = [], lang = "es" }) {
  const tx = HOME_TEXTS[lang] ?? HOME_TEXTS.es;
  const link = (path, text) => `<a href="${escapeHtml(localizePath(path, lang))}">${escapeHtml(text)}</a>`;
  const items = concerts.slice(0, HOME_NOSCRIPT_LIMIT).map((c) => {
    const band = c.band?.slug ? link(`/bands/${encodeURIComponent(c.band.slug)}`, c.band.name) : escapeHtml(c.band?.name ?? "");
    return `<li><time datetime="${escapeHtml(c.date)}">${escapeHtml(dateText(c, lang))}</time> \u00b7 ${band} \u00b7 ${escapeHtml(c.city ?? "")} \u00b7 ${escapeHtml(c.venue ?? "")}</li>`;
  }).join("");
  const list = concerts.length ? `<ul>${items}</ul>` : `<p>${tx.empty}</p>`;
  const bandLinks = bands.map((b) => `<li>${link(`/bands/${encodeURIComponent(b.slug)}`, b.name)}</li>`).join("");
  const styleLinks = styles.map((s) => `<li>${link(`/styles/${encodeURIComponent(s.slug)}`, s.name?.[lang] ?? s.name?.es ?? s.slug)}</li>`).join("");
  return `<h2>${tx.heading}</h2>${list}${bandLinks ? `<h2>${tx.bands}</h2><ul>${bandLinks}</ul>` : ""}${styleLinks ? `<h2>${tx.styles}</h2><ul>${styleLinks}</ul>` : ""}`;
}
