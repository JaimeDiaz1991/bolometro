// SEO for crawlers that do not run JavaScript: per-page metas injected into index.html,
// sitemap.xml and robots.txt. Pure functions; data comes from the repository (the Worker knows no band).
import { SITE_ORIGIN } from "../web/src/site.js";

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
};

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/** { route: "band"|"style", name, slug } -> { title, description, url } (plain text, not escaped).
 *  route "favorites": fixed Spanish texts, canonical /favorites and noindex (personal page). */
export function pageMeta({ route, name, slug = "", city = "", date = "" }) {
  if (route === "concert") {
    return {
      title: `Bol\u00f3metro \u00b7 ${name} en ${city} (${date})`,
      description: `Fecha, sala y entradas del concierto de ${name} en ${city} el ${date}.`,
      url: `${SITE_ORIGIN}/conciertos/${encodeURIComponent(slug)}`,
    };
  }
  if (route === "favorites") {
    return { title: "Bol\u00f3metro \u00b7 Mis favoritos", description: "Tus grupos favoritos y sus pr\u00f3ximos conciertos.", url: `${SITE_ORIGIN}/favorites`, noindex: true };
  }
  if (route === "accessibility") {
    return { title: "Bol\u00f3metro \u00b7 Declaraci\u00f3n de accesibilidad", description: "Estado de accesibilidad de Bol\u00f3metro seg\u00fan WCAG 2.2 AA, limitaciones conocidas y c\u00f3mo informar de un problema.", url: `${SITE_ORIGIN}/accesibilidad` };
  }
  if (route === "privacy") {
    return { title: "Bol\u00f3metro \u00b7 Privacidad", description: "Qu\u00e9 datos guarda Bol\u00f3metro en tu navegador y qu\u00e9 mide la anal\u00edtica an\u00f3nima de favoritos, que solo se activa si la aceptas.", url: `${SITE_ORIGIN}/privacidad` };
  }
  if (route === "metrics") {
    return { title: "Bol\u00f3metro \u00b7 M\u00e9tricas de favoritos", description: "M\u00e9tricas agregadas y an\u00f3nimas de favoritos.", url: `${SITE_ORIGIN}/metrics`, noindex: true };
  }
  const tpl = TEMPLATES[route];
  const fill = (text) => text.replace("{name}", () => name);
  return {
    title: fill(tpl.title),
    description: fill(tpl.description),
    url: `${SITE_ORIGIN}${tpl.base}${encodeURIComponent(slug)}`,
  };
}

// Replaces the content attribute of <meta name|property="key">
function setMeta(html, key, value) {
  const re = new RegExp(`(<meta\\s[^>]*?(?:name|property)="${key}"[^>]*?\\scontent=")[^"]*(")`);
  return html.replace(re, (_, a, b) => a + escapeHtml(value) + b);
}

/** Rewrites the head of index.html. Every field is optional; `noindex` adds the robots meta once. */
export function renderHead(html, { title, description, url, noindex = false, noscript, jsonld }) {
  let out = html;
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

/** sitemap.xml with the home, every band and every style (lastmod from the band's updated_on) */
export function buildSitemap({ bands, styles, concerts = [] }) {
  const entry = (path, lastmod) =>
    `  <url>\n    <loc>${escapeHtml(SITE_ORIGIN + path)}</loc>\n${lastmod ? `    <lastmod>${lastmod}</lastmod>\n` : ""}  </url>`;
  const dates = bands.map((b) => b.updated_on).filter(Boolean).sort();
  const urls = [
    entry("/", dates.at(-1)),
    entry("/accesibilidad"),
    entry("/privacidad"),
    ...bands.map((b) => entry(`/bands/${encodeURIComponent(b.slug)}`, b.updated_on)),
    ...styles.map((s) => entry(`/styles/${encodeURIComponent(s.slug)}`)),
    ...concerts.map((c) => entry(`/conciertos/${encodeURIComponent(c.slug)}`, c.checked_on)),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

export function buildRobots() {
  return `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`;
}

/** "2027-04-29" or, for a multi-day event, "2027-04-29 / 2027-05-01 (d\u00eda por confirmar)" when the day is unconfirmed. */
export function dateText(c) {
  if (!c.date_end) return c.date;
  return `${c.date} / ${c.date_end}${c.date_confirmed === false ? " (d\u00eda por confirmar)" : ""}`;
}

/** Static HTML (shown only without JS) for a band page: name and upcoming concerts. Every value is escaped. */
export function bandNoscript({ name, concerts }) {
  const items = concerts
    .map((c) => `<li><time datetime="${escapeHtml(c.date)}">${escapeHtml(dateText(c))}</time> · ${escapeHtml(c.city ?? "")} · ${escapeHtml(c.venue ?? "")}</li>`)
    .join("");
  const list = concerts.length ? `<ul>${items}</ul>` : "<p>No hay conciertos pr\u00f3ximos. / No upcoming concerts.</p>";
  return `<h2>${escapeHtml(name)}</h2>${list}`;
}

/** Plain text (shown only without JS) of a concert page. Everything escaped. */
export function concertNoscript({ band, date, date_end, date_confirmed, time, city, venue }) {
  const when = [dateText({ date, date_end, date_confirmed }), time].filter(Boolean).join(" ");
  return `<h2>${escapeHtml(band.name)}</h2><p>${escapeHtml(when)} \u00b7 ${escapeHtml(city ?? "")} \u00b7 ${escapeHtml(venue ?? "")}</p>`;
}
