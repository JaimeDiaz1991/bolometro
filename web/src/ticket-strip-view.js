// BOLO-150: ticket strip view (DOM built with text nodes; nothing inline)
import { buildStrip, STRIP_HREF } from "./ticket-strip.js";
import { ACTION_KEYS, primaryAction, saleTexts } from "./shared/sale-state.ts";
import { concertPath } from "./shared/paths.ts";
import { currentLanguage, localHref, t } from "./i18n.js";

function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

const GROUP_KEYS = { urgent: "stripUrgent", soon: "stripSoon", last: "stripLast", new: "stripNew" };

function action({ concert: c, state }, label) {
  const kind = primaryAction(state);
  const url = { register: state.registrationUrl, presale: state.presaleUrl ?? state.buyUrl, buy: state.buyUrl }[kind];
  if (kind === "none" || kind === "resale") return null;
  const text = t(ACTION_KEYS[kind]);
  const named = t("stripCardLabel", { label: text, ...label });
  // The remind menu is not wired here yet (BOLO-149): link to the concert page
  if (kind === "remind" || !url) {
    if (!c.slug) return null;
    return el("a", { class: "strip-action", href: localHref(concertPath(c.slug)), "data-link": "", "aria-label": named }, text);
  }
  return el("a", { class: "strip-action", href: url, rel: "noopener noreferrer", target: "_blank", "aria-label": named }, text);
}

function card(item, now) {
  const c = item.concert;
  const label = { band: c.artist ?? "", place: c.city ?? "", date: c.fullDate ?? c.date };
  const [main] = saleTexts(item.state, now, currentLanguage());
  const li = el("li", { class: "strip-card" });
  li.append(el("p", { class: "strip-band" }, c.artist ?? ""), el("p", { class: "strip-meta" }, `${c.city ?? ""} · ${label.date}`));
  li.append(el("p", { class: "strip-stamp" }, t(main.key, main.params)));
  if (item.state.isExtraDate) li.append(el("p", { class: "strip-stamp strip-stamp-new" }, t("saleExtraDate")));
  const link = action(item, label);
  if (link) li.append(link);
  return li;
}

/** Section with the sale buckets, or null if there are no candidates. */
export function renderTicketStrip(concerts, { now = new Date(), favorites = new Set() } = {}) {
  const groups = buildStrip(concerts, { now, favorites });
  if (groups.length === 0) return null;
  const section = el("section", { class: "ticket-strip", "aria-labelledby": "strip-title" }, el("h2", { id: "strip-title" }, t("stripTitle")));
  for (const g of groups) {
    const box = el("div", { class: "strip-group" }, el("h3", {}, t(GROUP_KEYS[g.id])));
    box.append(el("ul", { class: "strip-list" }, ...g.items.map((i) => card(i, now))));
    box.append(el("a", { class: "strip-all", href: localHref(STRIP_HREF), "data-link": "" }, t("stripSeeAll")));
    section.append(box);
  }
  return section;
}
