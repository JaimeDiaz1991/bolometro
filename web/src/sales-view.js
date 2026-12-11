// BOLO-151: /entradas, agenda de ventas. DOM con nodos de texto; nada inline.
import { buildSalesAgenda, groupByMilestoneDay } from "./sales-agenda.js";
import { ACTION_KEYS, primaryAction, saleTexts } from "./shared/sale-state.ts";
import { favoritesFeedUrl } from "./shared/ical.js";
import { concertPath } from "./shared/paths.ts";
import { currentLanguage, localHref, t } from "./i18n.js";
import { formatDate } from "./format.ts";

const el = (tag, attributes = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
};

const SECTION_KEYS = {
  registration: "salesSectionRegistration", presale: "salesSectionPresale", soon: "salesSectionSoon",
  limited: "salesSectionLimited", back: "salesSectionBack", new: "salesSectionNew",
};

function row(item, now, time) {
  const c = item.concert;
  const band = c.artist ?? c.band?.name ?? "";
  const date = c.fullDate ?? c.date;
  const [main] = saleTexts(item.state, now, currentLanguage());
  const li = el("li", { class: "sales-row" });
  const kind = primaryAction(item.state);
  const text = kind === "none" || kind === "resale" ? t("stripSeeAll") : t(ACTION_KEYS[kind]);
  li.append(
    time ? el("span", { class: "sales-time" }, time) : "",
    el("span", { class: "sales-band" }, band),
    el("span", { class: "sales-meta" }, `${c.city ?? ""} · ${date}`),
    el("span", { class: "sales-stamp" }, t(main.key, main.params)),
  );
  if (c.slug) {
    const label = t("salesRowLabel", { label: text, band, place: c.city ?? "", date });
    li.append(el("a", { class: "sales-action", href: localHref(concertPath(c.slug)), "data-link": "", "aria-label": label }, text));
  }
  return li;
}

function section(s, now) {
  const box = el("section", { class: "sales-section", "aria-labelledby": `sales-${s.id}` }, el("h2", { id: `sales-${s.id}` }, t(SECTION_KEYS[s.id])));
  if (s.id === "soon") {
    for (const d of groupByMilestoneDay(s.items)) {
      const label = formatDate(d.day, currentLanguage());
      box.append(el("h3", { class: "day-heading" }, label), el("ul", { class: "sales-list" }, ...d.items.map((i) => row(i, now, i.time))));
    }
  } else {
    box.append(el("ul", { class: "sales-list" }, ...s.items.map((i) => row(i, now, ""))));
  }
  return box;
}

/** `favoriteSlugs`: slugs para el feed; `favorites`: Set para ordenar. */
export function paintSales(container, concerts, { now = new Date(), favorites = new Set(), favoriteSlugs = [] } = {}) {
  const sections = buildSalesAgenda(concerts, { now, favorites });
  const root = el("div", { class: "sales-page" }, el("p", { class: "sales-intro" }, t("salesIntro")));
  const feed = favoritesFeedUrl(favoriteSlugs, { https: true });
  if (feed) root.append(el("a", { class: "sales-calendar", href: feed }, t("salesAddFavorites")));
  if (sections.length === 0) {
    root.append(el("p", { id: "sales-empty", tabindex: "-1" }, t("salesEmpty"), " ", el("a", { href: localHref("/"), "data-link": "" }, t("salesEmptyLink"))));
  } else root.append(...sections.map((s) => section(s, now)));
  container.replaceChildren(root);
}
