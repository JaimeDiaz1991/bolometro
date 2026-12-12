// Hides rows already rendered (no re-render) and mirrors the state in the URL
import { filterConcerts, readFilters, writeFilters } from "../../../web/src/filters.js";

export function init(form, win = window) {
  const doc = form.ownerDocument;
  const rows = [...doc.querySelectorAll("li.concert")].map((el) => {
    const d = el.dataset;
    const concert = { band: d.name, venue: d.venue, city: d.city, area: d.area, date: d.date, dateEnd: d.end || null };
    return { el, concert, styles: d.styles.split(" ") };
  });
  let state = readFilters(win.location.search);
  const { city, style, q } = form.elements;
  city.value = state.city;
  style.value = state.style;
  q.value = state.q ?? "";

  const apply = () => {
    const shown = new Set(filterConcerts(rows.map((r) => r.concert), state));
    let total = 0;
    for (const r of rows) {
      r.el.hidden = !shown.has(r.concert) || Boolean(state.style && !r.styles.includes(state.style));
      if (!r.el.hidden) total++;
    }
    for (const section of doc.querySelectorAll("section[data-month]")) section.hidden = !section.querySelector("li.concert:not([hidden])");
    form.querySelector("[data-empty]").hidden = total > 0;
  };
  const update = (patch) => {
    state = { ...state, ...patch };
    win.history.replaceState(null, "", `${win.location.pathname}${writeFilters(state)}`);
    apply();
  };
  form.addEventListener("input", () => update({ city: city.value, style: style.value, q: q.value }));
  form.addEventListener("submit", (event) => event.preventDefault());
  doc.addEventListener("ssr:range", (event) => update(event.detail));
  form.hidden = false;
  apply();
}
