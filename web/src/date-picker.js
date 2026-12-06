// Date range button and sheet (BOLO-111). The sheet is opened and closed by filter-bar.js.
// Every tap repaints the whole list: `state.datesPending`, `datesMonth` and `datesScroll` survive in `state`.
import { addMonths, dayLabel, daysWithConcerts, monthCells, monthKey, monthLabel, monthName, monthOf, monthRange, monthTitle,
  overlaps, pickDay, PRESETS, presetRange, rangeLabel, weekdayLabels } from "./date-range.js";
import { currentLanguage, t } from "./i18n.js";
import { todayInMadrid } from "./shared/dates.ts";

const MAX_MONTHS = 24;

function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

function button(attributes, text, onClick) {
  const b = el("button", { type: "button", ...attributes }, text);
  if (onClick) b.addEventListener("click", onClick);
  return b;
}

function calendarIcon() {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", class: "dates-icon", "aria-hidden": "true", focusable: "false" })) svg.setAttribute(k, v);
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5");
  svg.append(path);
  return svg;
}

export const datesText = (filters) => rangeLabel(filters.from, filters.to, currentLanguage(), t("anyDate"));

/** Copy of the filters with the given range, or without any. */
export function withRange(filters, range) {
  const { from: _from, to: _to, ...rest } = filters;
  return range ? { ...rest, from: range.from, to: range.to } : rest;
}

// Months from the current one: at least 3, up to the last concert or the end of the range
function monthList(today, concerts, to) {
  const last = [to ?? "", ...concerts.map((c) => c.dateEnd ?? c.date)].sort().at(-1);
  const months = [monthOf(today)];
  while (months.length < MAX_MONTHS && (months.length < 3 || monthKey(months.at(-1)) < last.slice(0, 7))) months.push(addMonths(months.at(-1), 1));
  return months;
}

/**
 * `concerts`: the ones matching every other filter (dots and preview count); `allConcerts`: how far the months go.
 * Returns [toggle, dialog].
 */
export function renderDateFilter({ filters, concerts, allConcerts = concerts, state, update, total }) {
  const locale = currentLanguage();
  const today = todayInMadrid();
  const { from, to } = filters;
  const pending = Boolean(state.datesPending && from);
  const marked = daysWithConcerts(concerts);
  const label = datesText(filters);

  const toggle = button({ id: "dates-toggle", class: "filters-toggle dates-toggle", "aria-expanded": "false",
    "aria-controls": "dates-panel", "aria-label": `${t("datesTitle")}: ${label}` }, "");
  toggle.append(calendarIcon(), el("span", {}, label));

  const choose = (range, focus, stillPending = false) => {
    state.datesPending = stillPending;
    update(withRange(filters, range), focus);
  };

  const presets = el("div", { class: "date-presets", role: "group", "aria-label": t("datePresets") },
    ...PRESETS.map((id) => {
      const range = presetRange(id, today);
      const active = !pending && (range ? range.from === from && range.to === to : !from);
      return button({ id: `preset-${id}`, class: "city-option", "aria-pressed": String(active) }, t(`preset_${id}`),
        () => choose(range, `preset-${id}`));
    }));

  const bound = (key, value) => `${t(key)}: ${value ? dayLabel(value, locale) : "—"}`;
  const bounds = el("p", { class: "date-bounds" },
    button({ id: "date-from", class: "city-option" }, bound("dateFrom", from), () => choose(null, "date-from")),
    el("span", { "aria-hidden": "true" }, "→"),
    el("span", { class: "date-to" }, bound("dateTo", pending ? "" : to)));

  const hint = el("p", { class: "dates-hint" }, pending ? t("datesPickEnd") : "");
  const dayButtons = [];
  const preview = (day) => {
    if (!pending || globalThis.matchMedia?.("(hover: hover)")?.matches !== true) return;
    const [start, end] = [from, day].sort();
    for (const b of dayButtons) b.classList.toggle("preview", b.dataset.date >= start && b.dataset.date <= end);
    const count = concerts.filter((c) => overlaps(c, start, end)).length;
    hint.textContent = t("datesPreview", { range: rangeLabel(start, end, locale), count });
  };

  const endPreview = () => {
    if (!pending) return;
    for (const b of dayButtons) b.classList.remove("preview");
    hint.textContent = t("datesPickEnd");
  };

  const dayButton = (date) => {
    const has = marked.has(date);
    const b = button({ id: `day-${date}`, class: has ? "picker-day has-concert" : "picker-day", "data-date": date,
      "aria-label": has ? t("dayHasConcerts", { date: dayLabel(date, locale) }) : dayLabel(date, locale),
      "aria-pressed": String(Boolean(from) && date >= from && date <= to) }, String(Number(date.slice(8))), () => {
      const next = pickDay({ from, pending }, date);
      choose(next, `day-${date}`, next.pending);
    });
    if (date === today) b.setAttribute("aria-current", "date");
    if (has) b.append(el("span", { class: "date-dot", "aria-hidden": "true" }));
    b.disabled = date < today;
    b.addEventListener("pointerenter", () => preview(date));
    b.addEventListener("focus", () => preview(date));
    dayButtons.push(b);
    return b;
  };

  const months = monthList(today, allConcerts, to);
  const track = el("div", { class: "dates-months" }, ...months.map((month) => {
    const key = monthKey(month);
    return el("section", { class: "dates-month", "data-month": key },
      el("h3", { class: "dates-month-title" }, monthTitle(month, locale)),
      el("div", { class: "picker-grid" },
        ...weekdayLabels(locale).map((d) => el("span", { class: "picker-weekday", "aria-hidden": "true" }, d)),
        ...monthCells(month).map((date) => (date ? dayButton(date) : el("span", { "aria-hidden": "true" })))),
      button({ id: `month-${key}`, class: "city-option whole-month" }, t("wholeMonth", { month: monthName(`${key}-01`, locale) }),
        () => choose(monthRange(key, today), `month-${key}`)));
  }));

  track.addEventListener("pointerleave", endPreview);
  track.addEventListener("focusout", (event) => { if (!track.contains(event.relatedTarget)) endPreview(); });

  // Arrows and swipe share `state.datesMonth`, the first visible month
  const clamp = (i) => Math.max(0, Math.min(months.length - 1, i));
  const prev = button({ id: "dates-prev", class: "city-option" }, "‹", () => show(state.datesMonth - 1));
  const next = button({ id: "dates-next", class: "city-option" }, "›", () => show(state.datesMonth + 1));
  const paintArrows = () => {
    const i = state.datesMonth;
    prev.setAttribute("aria-label", t("prevMonth", { month: monthLabel(addMonths(months[0], i - 1), locale) }));
    next.setAttribute("aria-label", t("nextMonth", { month: monthLabel(addMonths(months[0], i + 1), locale) }));
    prev.disabled = i <= 0;
    next.disabled = i >= months.length - 1;
  };
  const show = (i) => {
    state.datesMonth = clamp(i);
    paintArrows();
    track.scrollTo?.({ left: track.children[state.datesMonth].offsetLeft });
  };
  state.datesMonth = clamp(state.datesMonth ?? 0);
  paintArrows();
  track.addEventListener("scroll", () => {
    const width = track.children[0].offsetWidth;
    if (!width) return;
    state.datesMonth = clamp(Math.round(track.scrollLeft / width));
    paintArrows();
  });

  const clear = button({ id: "dates-clear", class: "city-option" }, t("datesClear"), () => choose(null, "preset-any"));
  clear.disabled = !from;
  const body = el("div", { class: "sheet-body dates-body" }, presets, bounds,
    el("div", { class: "dates-nav" }, prev, next), track, hint,
    el("p", { class: "dates-legend" }, el("span", { class: "date-dot", "aria-hidden": "true" }), " ", t("datesLegend")));
  body.addEventListener("scroll", () => { state.datesScroll = body.scrollTop; });

  const dialog = el("dialog", { id: "dates-panel", class: "sheet filters-sheet dates-sheet", "aria-labelledby": "dates-title" },
    el("div", { class: "sheet-handle", "aria-hidden": "true" }),
    el("div", { class: "sheet-head" }, el("h2", { id: "dates-title" }, t("datesTitle")),
      button({ class: "sheet-close", "data-sheet-close": "" }, t("close"))),
    body,
    el("div", { class: "sheet-footer" },
      el("p", { class: "dates-summary", role: "status" }, `${label}: ${t("concertCount", { count: total })}`),
      clear, button({ class: "show-results", "data-sheet-close": "" }, t("filtersShow", { count: total }))));
  return [toggle, dialog];
}

/** Puts the swiped month and the vertical scroll back once the sheet is open. */
export function restoreDatesScroll(dialog, state) {
  const track = dialog.querySelector(".dates-months");
  const month = track.children[state.datesMonth ?? 0];
  if (month) track.scrollLeft = month.offsetLeft;
  dialog.querySelector(".dates-body").scrollTop = state.datesScroll ?? 0;
}
