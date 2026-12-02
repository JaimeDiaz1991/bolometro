// Modelo de vista -> nodos DOM. Los datos nunca se interpretan como HTML: todo con createElement/textContent.
import { t } from "./messages.js";

function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children); // las cadenas se insertan como nodos de texto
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
  container.replaceChildren(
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
