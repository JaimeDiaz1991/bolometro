// String templates: `html` escapes every interpolation except values that are already SafeHtml.
class SafeHtml {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}
const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const render = (v) => {
  if (v instanceof SafeHtml) return v.value;
  if (Array.isArray(v)) return v.map(render).join("");
  if (v === null || v === undefined || v === false) return "";
  return String(v).replace(/[&<>"']/g, (ch) => ENTITIES[ch]);
};
// Interpolated attributes must always be quoted
export const html = (parts, ...values) => new SafeHtml(parts.reduce((out, part, i) => out + render(values[i - 1]) + part));

export const httpsUrl = (value) => (typeof value === "string" && /^https:\/\/[^\s]+$/i.test(value) ? value : null);

const TEXTS = {
  es: { title: "Próximos conciertos", city: "Ciudad", style: "Estilo", search: "Buscar", all: "Todos", tickets: "Entradas", fav: "Favorito", calendar: "Calendario", clear: "Quitar fecha", empty: "Sin conciertos con estos filtros" },
  en: { title: "Upcoming concerts", city: "City", style: "Style", search: "Search", all: "All", tickets: "Tickets", fav: "Favourite", calendar: "Calendar", clear: "Clear date", empty: "No concerts match these filters" },
};

const monthLabel = (iso, lang) =>
  new Intl.DateTimeFormat(lang, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso.slice(0, 7)}-01T00:00:00Z`));

const row = (c, t) => {
  const url = httpsUrl(c.ticket_url);
  return html`<li class="concert" data-band="${c.band.slug}" data-name="${c.band.name}" data-city="${c.city}" data-area="${c.area ?? c.city}" data-venue="${c.venue}" data-date="${c.date}" data-end="${c.date_end}" data-styles="${c.styles.join(" ")}">
<time datetime="${c.date}">${c.date}</time> <h3>${c.band.name}</h3> <p>${c.venue}, ${c.city}</p>
${url && html`<a href="${url}" rel="noopener noreferrer">${t.tickets}</a>`} <button type="button" data-fav="${c.band.slug}" aria-pressed="false" aria-label="${t.fav}: ${c.band.name}, ${c.venue}, ${c.date}" hidden>♥</button></li>`;
};

const options = (list, t) => [html`<option value="">${t.all}</option>`, ...list.map(([value, label]) => html`<option value="${value}">${label}</option>`)];

export function renderPage({ concerts, cities, styles, lang = "es", today }) {
  const t = TEXTS[lang];
  const months = new Map();
  for (const c of concerts) {
    // An event in progress that started in another month is grouped under the current one
    const key = (c.date < today ? today : c.date).slice(0, 7);
    if (!months.has(key)) months.set(key, []);
    months.get(key).push(c);
  }
  return String(html`<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${t.title} · Bolómetro (spike SSR)</title><meta name="robots" content="noindex"><script type="module" src="/assets/main.js"></script></head>
<body><main><h1>${t.title}</h1>
<form data-island="filters" hidden><label>${t.city} <select name="city">${options(cities.map((c) => [c, c]), t)}</select></label>
<label>${t.style} <select name="style">${options(styles.map((s) => [s.slug, s.name?.[lang] ?? s.slug]), t)}</select></label>
<label>${t.search} <input type="search" name="q"></label><p data-empty hidden>${t.empty}</p></form>
<details data-island="calendar" data-today="${today}" data-lang="${lang}" data-clear="${t.clear}"><summary>${t.calendar}</summary></details>
<div data-island="favorites">${[...months].map(([key, list]) => html`<section data-month="${key}"><h2>${monthLabel(key, lang)}</h2><ul>${list.map((c) => row(c, t))}</ul></section>`)}</div>
</main></body></html>`);
}
