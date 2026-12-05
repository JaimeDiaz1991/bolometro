// Month calendar -> DOM nodes. Data goes through createElement/textContent, never as HTML.
import { addMonths, adjacentConcertMonth, buildMonthGrid, dayLabel, initialMonth, isIsoDate, monthLabel, monthTitle, weekdayLabels } from "./calendar.js";
import { trackTicketClick } from "./analytics.js";
import { currentLanguage, localHref, t } from "./i18n.js";
import { STATUS_KEYS, statusText, ticketAction } from "./view.js";

function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

// "Today" in Madrid (the same zone the Worker uses); en-CA formats as YYYY-MM-DD
const todayIso = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date());

function detailItem(concert, linkBands) {
  const li = el("li", { class: "detail-item" });
  // Band: a link only with a slug and when the caller asks for it (redundant on the band page)
  if (linkBands && concert.artist) {
    const name = concert.bandSlug
      ? el("a", { class: "detail-band", href: localHref(`/bands/${encodeURIComponent(concert.bandSlug)}`), "data-link": "" }, concert.artist)
      : el("span", { class: "detail-band" }, concert.artist);
    li.append(name, " · ");
  }
  li.append(el("strong", {}, concert.city), ` · ${concert.venue}`);
  if (concert.time) li.append(el("span", { class: "detail-time" }, ` · ${t("time")}: ${concert.time}`));
  if (Object.hasOwn(STATUS_KEYS, concert.status)) {
    li.append(" ", el("span", { class: `status status-${concert.status}` }, statusText(concert)));
  }
  // ticketAction only accepts https links
  const ticket = ticketAction(concert);
  if (ticket) {
    const sold = ticket.kind === "soldOut";
    const link = el("a", { class: sold ? "tickets secondary" : "tickets", href: ticket.url, rel: "noopener noreferrer", target: "_blank" },
      t(sold ? "ticketsSoldOut" : "tickets"));
    link.addEventListener("click", trackTicketClick);
    li.append(" ", link);
  }
  return li;
}

function dayCell(cell, state, locale, today, select) {
  const td = el("td", { "data-date": cell.date, ...(cell.inMonth ? {} : { class: "outside" }) });
  const current = cell.date === today ? { "aria-current": "date" } : {};
  // Days of other months are inert: no button and no concerts shown (they are chosen from their own month)
  if (!cell.inMonth || cell.concerts.length === 0) {
    td.append(el("span", { class: "day", ...current }, String(cell.day)));
    return td;
  }
  const button = el("button", {
    type: "button",
    class: `day has-concert${state.selectedDate === cell.date ? " selected" : ""}`,
    "aria-label": t("dayWithConcerts", { date: dayLabel(cell.date, locale), count: cell.concerts.length }),
    "aria-pressed": String(state.selectedDate === cell.date),
    "data-date": cell.date,
    ...current,
  }, String(cell.day));
  button.addEventListener("click", () => select(cell.date));
  td.append(button);
  return td;
}

// Fixed nodes per host (nav, aria-live title and detail): they are created once and only their content changes
const parts = new WeakMap();

function buildParts(host) {
  const ctx = {};
  const prev = el("button", { type: "button", class: "nav", "data-nav": "prev" }, "‹");
  const next = el("button", { type: "button", class: "nav", "data-nav": "next" }, "›");
  const title = el("h2", { class: "month-title", "aria-live": "polite" });
  const detail = el("div", { class: "day-detail", "aria-live": "polite" });
  const holder = el("div", { class: "month-table" });
  const move = (n, which) => {
    ctx.state.month = addMonths(ctx.state.month, n);
    ctx.paint();
    host.querySelector(`button[data-nav="${which}"]`)?.focus();
  };
  prev.addEventListener("click", () => move(-1, "prev"));
  next.addEventListener("click", () => move(1, "next"));
  host.replaceChildren(el("div", { class: "month-header" }, prev, title, next), holder, detail);
  Object.assign(ctx, { prev, next, title, detail, holder });
  return ctx;
}

/**
 * Paints the calendar in `host`. `state` ({ month, selectedDate }) is filled in and updated here.
 * Navigating or selecting repaints only the calendar (no API call).
 */
export function mountCalendar(host, concerts, state, options = {}) {
  const { today = todayIso(), linkBands = false, onSelect } = options;
  const ctx = parts.get(host) ?? buildParts(host);
  parts.set(host, ctx);
  const locale = currentLanguage();
  const valid = concerts.filter((c) => isIsoDate(c.date));
  state.month ??= initialMonth(valid, today);
  const grid = buildMonthGrid(state.month, valid);
  // A selected day outside the shown month is dropped
  const shown = new Set(grid.flat().filter((cell) => cell.inMonth && cell.concerts.length > 0).map((c) => c.date));
  if (state.selectedDate && !shown.has(state.selectedDate)) {
    state.selectedDate = null;
    onSelect?.(null);
  }

  Object.assign(ctx, { state, paint: () => mountCalendar(host, concerts, state, options) });
  const select = (date) => {
    // Pressing the selected day again deselects it
    state.selectedDate = state.selectedDate === date ? null : date;
    ctx.paint();
    host.querySelector(`button[data-date="${date}"]`)?.focus();
    onSelect?.(state.selectedDate);
  };

  ctx.prev.setAttribute("aria-label", t("prevMonth", { month: monthLabel(addMonths(state.month, -1), locale) }));
  ctx.next.setAttribute("aria-label", t("nextMonth", { month: monthLabel(addMonths(state.month, 1), locale) }));
  ctx.title.textContent = monthTitle(state.month, locale);

  const head = el("tr", {}, ...weekdayLabels(locale).map((name) => el("th", { scope: "col" }, name)));
  const body = grid.map((week) => el("tr", {}, ...week.map((cell) => dayCell(cell, state, locale, today, select))));
  const table = el("table", { class: "month-grid", "aria-label": t("calendar") },
    el("thead", {}, head), el("tbody", {}, ...body));
  ctx.holder.replaceChildren(table);

  const selected = grid.flat().find((cell) => cell.inMonth && cell.date === state.selectedDate);
  if (selected) {
    ctx.detail.replaceChildren(el("h3", {}, dayLabel(selected.date, locale)),
      el("ul", { class: "detail-list" }, ...selected.concerts.map((c) => detailItem(c, linkBands))));
  } else {
    ctx.detail.replaceChildren(el("p", { class: "hint" }, t(shown.size > 0 ? "selectDay" : "noConcertsThisMonth")));
    if (shown.size === 0) {
      // Empty month: shortcuts to the nearest month with concerts on each side
      const jumps = el("div", { class: "month-jump" });
      for (const [dir, which, key] of [[-1, "prev", "jumpPrevConcerts"], [1, "next", "jumpNextConcerts"]]) {
        const target = adjacentConcertMonth(valid, state.month, dir);
        if (!target) continue;
        const button = el("button", { type: "button", class: "link-button", "data-jump": which },
          t(key, { month: monthLabel(target, locale) }));
        if (dir > 0) button.append(" ", el("span", { "aria-hidden": "true" }, "→"));
        button.addEventListener("click", () => {
          state.month = target;
          ctx.paint();
          host.querySelector(`button[data-nav="${which}"]`)?.focus();
        });
        jumps.append(button);
      }
      if (jumps.children.length > 0) ctx.detail.append(jumps);
    }
  }
}

/** Creates the calendar section and paints it. */
export function renderCalendar(concerts, state, options) {
  const section = el("section", { class: "calendar" });
  mountCalendar(section, concerts, state, options);
  return section;
}
