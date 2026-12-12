// BOLO-173: reduced home and band page that work without JS. The client replaces it entirely.
// Temporary deviation from ADR 0003: it reuses the classes of web/src/render.js (parity checked by tests-js/ssr.test.js).
import es from "../web/src/locales/es.json";
import en from "../web/src/locales/en.json";
import { localizePath } from "../web/src/shared/paths.ts";
import { html, httpsUrl } from "./html.js";
import { sanitizeProfile } from "./band-profile.js";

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

function row(c, n, lang, linkBands) {
  const status = statusOf(c);
  const url = ticketUrl(c);
  const end = c.date_end && c.date_end !== c.date ? c.date_end : null;
  const time = c.time ?? (c.doors ? text(lang, "doors", { time: c.doors }) : null);
  return html`<li class="concert"><time class="date-block" datetime="${c.date}"><span class="row-no" aria-hidden="true">${text(lang, "rowNumber", { n: pad(n) })}</span><span class="date-day">${format(c.date, lang, { day: "numeric" })}</span> <span class="date-month">${format(c.date, lang, { month: "short" })}</span> <span class="date-weekday">${end ? `– ${format(end, lang, { day: "numeric", month: "short" })}` : format(c.date, lang, { weekday: "short" })}</span></time>
<div class="details">${linkBands && c.band?.slug && html`<h3 class="band"><a href="${bandPath(c.band.slug, lang)}">${c.band.name}</a></h3>`}<span class="place"><strong>${c.city}</strong> · ${c.venue}</span>${time && html`<span class="time-info">${time}</span>`}${status && html`<span class="labels"><span class="status status-${status}">${text(lang, STATUS[status])}</span></span>`}${url && html`<a href="${url}" rel="noopener noreferrer">${text(lang, "tickets")}</a>`}</div></li>`;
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

export function homeListing({ concerts, lang, today }) {
  return String(concerts.length ? list(concerts, lang, today, true) : html`<p class="empty">${text(lang, "noConcerts")}</p>`);
}

export function homeExtras({ bands, styles, lang }) {
  const section = (heading, links) => links.length > 0 && html`<section class="directory"><h2>${heading}</h2><ul>${links.map(([href, label]) => html`<li><a href="${href}">${label}</a></li>`)}</ul></section>`;
  return String(html`${section(text(lang, "bandsHeading"), bands.map((b) => [bandPath(b.slug, lang), b.name]))}${section(lang === "en" ? "Styles" : "Estilos", styles.map((s) => [localizePath(`/styles/${encodeURIComponent(s.slug)}`, lang), styleName(styles, s.slug, lang)]))}`);
}

export function bandListing({ band, styles, concerts, lang, today }) {
  const { website, social, bio } = sanitizeProfile(band);
  const slugs = [band.styles?.primary, ...(band.styles?.secondary ?? [])].filter(Boolean);
  const links = [website, ...Object.values(social)].filter(Boolean);
  return String(html`<section class="band-card"><div class="band-card-head"><h2>${band.name}</h2></div>${bio?.[lang] && html`<p class="band-bio">${bio[lang]}</p>`}${slugs.length > 0 && html`<p class="band-card-label">${text(lang, "bandCardStyles")}</p><ul class="band-card-styles">${slugs.map((s) => html`<li><a href="${localizePath(`/styles/${encodeURIComponent(s)}`, lang)}">${styleName(styles, s, lang)}</a></li>`)}</ul>`}${links.length > 0 && html`<ul class="band-links">${links.map((url) => html`<li><a href="${url}" rel="noopener noreferrer">${new URL(url).hostname}</a></li>`)}</ul>`}</section>${concerts.length ? list(concerts, lang, today, false) : html`<p class="empty">${text(lang, "noConcertsBand")}</p>`}`);
}

// Puts the content into index.html. Function replacements: the data may contain "$"
export function injectSsr(page, { listing, extras = "", lang }) {
  let out = page
    .replace(/<div id="listing"[^>]*><\/div>/, () => `<div id="listing" data-ssr aria-busy="false" tabindex="-1">${listing}</div>`)
    .replace('<nav id="extras"></nav>', () => `<nav id="extras">${extras}</nav>`);
  if (lang === "en") {
    out = out.replace(/(<[^>]*\sdata-i18n="(skipToContent|stripTag|heading)"[^>]*>)[^<]*/g, (_, tag, key) => tag + html`${text(lang, key)}`);
  }
  return out;
}
