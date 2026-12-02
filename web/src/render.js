// View model -> DOM nodes. Data is never parsed as HTML: everything goes through createElement/textContent.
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
  const li = el("li", { class: "concert", "data-date": c.date },
    el("time", { datetime: c.date }, c.when),
    el("span", { class: "place" }, el("strong", {}, c.city), ` · ${c.venue}`),
  );
  if (c.tickets) li.append(externalLink(c.tickets, t("tickets"), "tickets"));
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
  footer.append(el("p", {}, t("updated", { date: view.updated })));
  return footer;
}

export function renderList(container, view) {
  const empty = el("p", { id: "no-concerts", class: "empty" }, t("noConcerts"));
  empty.hidden = view.concerts.length > 0;
  const count = el("p", { class: "count" }, t("concertCount", { count: view.concerts.length }));
  count.hidden = view.concerts.length === 0; // the "no concerts" message already says it
  container.replaceChildren(
    count,
    el("ul", { id: "concerts", class: "concerts" }, ...view.concerts.map(concertItem)),
    empty,
    sourcesFooter(view),
  );
}

export function renderLoading(container) {
  container.replaceChildren(el("p", { class: "status" }, t("loading")));
}

export function renderError(container, onRetry) {
  const button = el("button", { type: "button", class: "retry" }, t("retry"));
  button.addEventListener("click", onRetry);
  container.replaceChildren(el("p", { class: "status error" }, t("error")), button);
}
