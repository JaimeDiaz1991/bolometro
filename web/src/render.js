// View model -> DOM nodes. Data is never parsed as HTML: everything goes through createElement/textContent.
import { renderCalendar } from "./calendar-render.js";
import { t } from "./i18n.js";

function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children); // strings are inserted as text nodes
  return node;
}

function externalLink(url, text, className) {
  const a = el("a", { href: url, rel: "noopener noreferrer", target: "_blank" }, text);
  if (className) a.className = className;
  return a;
}

function concertItem(c) {
  const parts = c.dateParts ?? { day: "", month: "", weekday: "" };
  // The visual block is split in three; aria-label gives screen readers the full date
  const dateBlock = el("time", { class: "date-block", datetime: c.date, "aria-label": c.fullDate ?? c.date },
    el("span", { class: "date-day", "aria-hidden": "true" }, parts.day),
    el("span", { class: "date-month", "aria-hidden": "true" }, parts.month),
    el("span", { class: "date-weekday", "aria-hidden": "true" }, parts.weekday),
  );
  const timeInfo = el("span", { class: c.timePending ? "time-info time-pending" : "time-info" }, c.timeInfo ?? c.when);
  const details = el("div", { class: "details" },
    el("span", { class: "place" }, el("strong", {}, c.city), ` · ${c.venue}`),
    timeInfo,
  );
  if (c.isNext) {
    const labels = el("span", { class: "labels" }, el("span", { class: "badge" }, t("next")));
    if (c.daysLeft !== null && c.daysLeft !== undefined) {
      const text = c.daysLeft === 0 ? t("today") : t("daysLeft", { count: c.daysLeft });
      labels.append(el("span", { class: "countdown" }, text));
    }
    details.prepend(labels);
  }
  const li = el("li", { class: c.isNext ? "concert next" : "concert", "data-date": c.date }, dateBlock, details);
  if (c.ticketUrl) details.append(externalLink(c.ticketUrl, t("tickets"), "tickets"));
  return li;
}

function sourcesFooter(view) {
  const footer = el("footer", { class: "sources" });
  if (view.sources.length > 0) {
    const p = el("p", {}, `${t("sources")} `);
    view.sources.forEach((s, i) => {
      if (i > 0) p.append(", ");
      p.append(externalLink(s.url, s.text));
    });
    footer.append(p);
  }
  footer.append(el("p", {}, t("dataUpdated", { date: view.updated })));
  return footer;
}

/**
 * Calendar + list + sources in the same container. `calendarState` ({ month, selectedDate }) belongs to the
 * caller so the calendar survives repaints (for example a language change).
 */
export function renderList(container, view, calendarState = {}) {
  const hasConcerts = view.concerts.length > 0;
  const empty = el("p", { id: "no-concerts", class: "empty" }, t("noConcerts"));
  empty.hidden = hasConcerts;
  const count = el("p", { class: "count" }, t("concertCount", { count: view.concerts.length }));
  count.hidden = !hasConcerts; // the "no concerts" message already says it
  const heading = el("h2", { class: "list-heading" }, t("listHeading"));
  heading.hidden = !hasConcerts;
  const nodes = [];
  if (hasConcerts) nodes.push(renderCalendar(view.concerts, calendarState, {}));
  nodes.push(heading, count,
    el("ul", { id: "concerts", class: "concerts" }, ...view.concerts.map(concertItem)),
    empty,
    sourcesFooter(view));
  container.replaceChildren(...nodes);
}

export function renderLoading(container) {
  container.replaceChildren(el("p", { class: "status" }, t("loading")));
}

export function renderError(container, onRetry) {
  const button = el("button", { type: "button", class: "retry" }, t("retry"));
  button.addEventListener("click", onRetry);
  container.replaceChildren(el("p", { class: "status error" }, t("error")), button);
}
