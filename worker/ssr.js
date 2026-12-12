// BOLO-173/174: reduced home, band and style pages (plus favorites and 404 shells) that work without JS. The client replaces it entirely.
// Temporary deviation from ADR 0003: it reuses the classes of web/src/render.js (parity checked by tests-js/ssr.test.js).
import es from "../web/src/locales/es.json";
import en from "../web/src/locales/en.json";
import { localizePath } from "../web/src/shared/paths.ts";
import { html, httpsUrl } from "./html.js";
import { sanitizeProfile } from "./band-profile.js";
import { bandsWithStyle, hasFilters } from "../web/src/filters.js";
import { MAX_QUERY } from "../web/src/search.js";

const LOCALES = { es, en };
const text = (lang, key, values = {}) => (LOCALES[lang] ?? es)[key].replace(/\{\{(\w+)\}\}/g, (_, k) => values[k]);
const pad = (n) => String(n).padStart(2, "0");
const utcDate = (iso) => {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
};
const format = (iso, lang, options) => new Intl.DateTimeFormat(lang, { ...options, timeZone: "UTC" }).format(utcDate(iso));
const bandPath = (slug, lang) => localizePath(`/bands/${encodeURIComponent(slug)}`, lang);
const styleName = (styles, slug, lang) => {
  const name = styles.find((s) => s.slug === slug)?.name;
  return name?.[lang] ?? name?.es ?? slug;
};

const STATUS = { cancelled: "statusCancelled", postponed: "statusPostponed", sold_out: "statusSoldOut" };
const statusOf = (c) => {
  if (c.status === "cancelled" || c.status === "postponed") return c.status;
  return c.status === "sold_out" || c.ticket_check?.availability === "sold_out" ? "sold_out" : null;
};
// Tickets link: https only, not cancelled, postponed or sold out, and not flagged as broken by the check
export const ticketUrl = (c) =>
  statusOf(c) || c.ticket_check?.state === "broken" || c.ticket_check?.state === "mismatch" ? null : httpsUrl(c.ticket_url);

// BOLO-176: empty slot that web/src/islands.js fills with the heart; without JS there is no button
const favIsland = ({ slug, name }, source, className) => html`<div${className && html` class="${className}"`} data-island="fav" data-slug="${slug}" data-name="${name}" data-source="${source}"></div>`;

function row(c, n, lang, linkBands) {
  const status = statusOf(c);
  const url = ticketUrl(c);
  const end = c.date_end && c.date_end !== c.date ? c.date_end : null;
  const time = c.time ?? (c.doors ? text(lang, "doors", { time: c.doors }) : null);
  return html`<li class="concert"><time class="date-block" datetime="${c.date}"><span class="row-no" aria-hidden="true">${text(lang, "rowNumber", { n: pad(n) })}</span><span class="date-day">${format(c.date, lang, { day: "numeric" })}</span> <span class="date-month">${format(c.date, lang, { month: "short" })}</span> <span class="date-weekday">${end ? `– ${format(end, lang, { day: "numeric", month: "short" })}` : format(c.date, lang, { weekday: "short" })}</span></time>
<div class="details">${linkBands && c.band?.slug && html`<h3 class="band"><a href="${bandPath(c.band.slug, lang)}">${c.band.name}</a></h3>`}<span class="place"><strong>${c.city}</strong> · ${c.venue}</span>${time && html`<span class="time-info">${time}</span>`}${status && html`<span class="labels"><span class="status status-${status}">${text(lang, STATUS[status])}</span></span>`}${url && html`<a href="${url}" rel="noopener noreferrer">${text(lang, "tickets")}</a>`}</div>${linkBands && c.band?.slug && c.band.name && favIsland(c.band, "concert", "row-fixed")}</li>`;
}

// Grouped by month; an ongoing festival goes into the current month
function list(concerts, lang, today, linkBands) {
  const months = new Map();
  for (const c of concerts) {
    const key = (c.date < today ? today : c.date).slice(0, 7);
    if (!months.has(key)) months.set(key, []);
    months.get(key).push(c);
  }
  return html`<ul class="concerts" id="concerts">${[...months].map(([key, items]) => {
    const count = text(lang, items.length === 1 ? "monthCount_one" : "monthCount_other", { n: pad(items.length) });
    return html`<li class="month-group"><h2 class="month-heading"><span class="month-name">${format(`${key}-01`, lang, { month: "long" })}</span> <span class="month-year">${key.slice(0, 4)}</span> <span class="month-count">${count}</span></h2><ul class="month-concerts">${items.map((c, i) => row(c, i + 1, lang, linkBands))}</ul></li>`;
  })}</ul>`;
}

// BOLO-175: server side filtering without JS. Inside <noscript>, so the SPA users never see it (no CLS, no clash)
function filterForm({ filters, cities, metro, styles, hasFestivals, lang }) {
  const action = localizePath("/", lang);
  const select = (name, label, all, current, options) => html`<p><label>${text(lang, label)} <select name="${name}"><option value="">${text(lang, all)}</option>${options.map(([value, name]) => html`<option value="${value}"${value === current && html` selected`}>${name}</option>`)}</select></label></p>`;
  const input = (type, name, label, value) => html`<p><label>${text(lang, label)} <input type="${type}" name="${name}" value="${value ?? ""}"${name === "q" && html` maxlength="${MAX_QUERY}"`}></label></p>`;
  const cityName = (city) => (metro.includes(city) ? text(lang, "metroArea", { area: city }) : city);
  return html`<noscript><form method="get" action="${action}" aria-label="${text(lang, "filtersLabel")}">${select("estilo", "filterStyle", "allStyles", filters.style, styles.map((s) => [s.slug, styleName(styles, s.slug, lang)]))}${select("ciudad", "filterCity", "allCities", filters.city, cities.map((c) => [c, cityName(c)]))}${input("date", "from", "dateFrom", filters.from)}${input("date", "to", "dateTo", filters.to)}${input("search", "q", "searchLabel", filters.q)}${(hasFestivals || filters.hideFestivals) && html`<p><label><input type="checkbox" name="festivals" value="0"${filters.hideFestivals && html` checked`}> ${text(lang, "filterNoFestivals")}</label></p>`}<p><button type="submit">${text(lang, "filterApply")}</button> <a href="${action}">${text(lang, "clearFilters")}</a></p></form></noscript>`;
}

export function homeListing({ concerts, lang, today, form }) {
  const empty = form && hasFilters(form.filters) ? "noConcertsFilters" : "noConcerts";
  return String(html`${form && filterForm({ ...form, lang })}${concerts.length ? list(concerts, lang, today, true) : html`<p class="empty">${text(lang, empty)}</p>`}`);
}

const section = (heading, links) => links.length > 0 && html`<section class="directory"><h2>${heading}</h2><ul>${links.map(([href, label]) => html`<li><a href="${href}">${label}</a></li>`)}</ul></section>`;
const stylePath = (slug, lang) => localizePath(`/styles/${encodeURIComponent(slug)}`, lang);
const homeLink = (lang) => html`<p><a href="${localizePath("/", lang)}">${text(lang, "backHome")}</a></p>`;

export function homeExtras({ bands, styles, lang }) {
  return String(html`${section(text(lang, "bandsHeading"), bands.map((b) => [bandPath(b.slug, lang), b.name]))}${section(lang === "en" ? "Styles" : "Estilos", styles.map((s) => [stylePath(s.slug, lang), styleName(styles, s.slug, lang)]))}`);
}

export function styleListing({ concerts, lang, today }) {
  return String(concerts.length ? list(concerts, lang, today, true) : html`<p class="empty">${text(lang, "noConcertsStyleOnly")}</p>`);
}

// Same order as paintExtras in web/src/app.js: parent, sub-styles, bands (with descendants) and back home
export function styleExtras({ slug, bands, styles, lang }) {
  const parent = styles.find((s) => s.slug === styles.find((c) => c.slug === slug)?.parent);
  const link = (s) => [stylePath(s.slug, lang), styleName(styles, s.slug, lang)];
  return String(html`${section(text(lang, "parentStyle"), parent ? [link(parent)] : [])}${section(text(lang, "subStyles"), styles.filter((s) => s.parent === slug).map(link))}${section(text(lang, "bandsOfStyle"), bandsWithStyle(bands, styles, slug).map((b) => [bandPath(b.slug, lang), b.name]))}${homeLink(lang)}`);
}

// Shells without data (favorites, 404): the message and a link to the agenda
export function messageListing({ key, lang }) {
  return String(html`<p class="empty">${text(lang, key)}</p>${homeLink(lang)}`);
}

export const uiText = (lang, key) => text(lang, key);

export function bandListing({ band, styles, concerts, lang, today }) {
  const { website, social, bio } = sanitizeProfile(band);
  const slugs = [band.styles?.primary, ...(band.styles?.secondary ?? [])].filter(Boolean);
  const links = [website, ...Object.values(social)].filter(Boolean);
  return String(html`<section class="band-card"><div class="band-card-head"><h2>${band.name}</h2>${favIsland(band, "band")}</div>${bio?.[lang] && html`<p class="band-bio">${bio[lang]}</p>`}${slugs.length > 0 && html`<p class="band-card-label">${text(lang, "bandCardStyles")}</p><ul class="band-card-styles">${slugs.map((s) => html`<li><a href="${localizePath(`/styles/${encodeURIComponent(s)}`, lang)}">${styleName(styles, s, lang)}</a></li>`)}</ul>`}${links.length > 0 && html`<ul class="band-links">${links.map((url) => html`<li><a href="${url}" rel="noopener noreferrer">${new URL(url).hostname}</a></li>`)}</ul>`}</section>${concerts.length ? list(concerts, lang, today, false) : html`<p class="empty">${text(lang, "noConcertsBand")}</p>`}`);
}

// Puts the content into index.html. Function replacements: the data may contain "$".
// `heading` replaces the h1 text; `marker: false` omits data-ssr (views the client paints without loadAndRender).
export function injectSsr(page, { listing, extras = "", lang, heading, marker = true }) {
  let out = page
    .replace(/<div id="listing"[^>]*><\/div>/, () => `<div id="listing"${marker ? " data-ssr" : ""} aria-busy="false" tabindex="-1">${listing}</div>`)
    .replace('<nav id="extras"></nav>', () => `<nav id="extras">${extras}</nav>`);
  if (lang === "en") {
    out = out.replace(/(<[^>]*\sdata-i18n="(skipToContent|stripTag|heading)"[^>]*>)[^<]*/g, (_, tag, key) => tag + html`${text(lang, key)}`);
  }
  if (heading !== undefined) {
    out = out.replace(/(<[^>]*\sdata-i18n="heading"[^>]*>)[^<]*/, (_, tag) => tag + html`${heading}`);
  }
  return out;
}
