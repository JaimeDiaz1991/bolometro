// BOLO-150: ticket strip view (DOM built with text nodes; nothing inline)
import { buildStrip, deadlineMs, SOON_DAYS, STRIP_HREF, URGENT_HOURS } from "./ticket-strip.js";
import { primaryAction, saleState, saleTexts } from "./shared/sale-state.ts";
import { keyInstants } from "./sale-clock.js";
import { renderSaleAction } from "./sale-view.js";
import { renderSalesSubscribe } from "./subscribe.js";
import { currentLanguage, localHref, t } from "./i18n.js";

function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

const GROUP_KEYS = { urgent: "stripUrgent", soon: "stripSoon", last: "stripLast", new: "stripNew" };

function action({ concert: c, state }, label, now) {
  const kind = primaryAction(state);
  if (kind === "none" || kind === "resale") return null;
  // BOLO-148: same creator as the rows; "Remind me" opens the sheet (BOLO-149)
  return renderSaleAction(c, state, { className: "strip-action", labelKey: "stripCardLabel", place: label.place, track: false, now, pageLink: true });
}

function card(item, now) {
  const c = item.concert;
  const label = { band: c.artist ?? "", place: c.city ?? "", date: c.fullDate ?? c.date };
  const [main] = saleTexts(item.state, now, currentLanguage());
  const li = el("li", { class: "strip-card" });
  li.append(el("p", { class: "strip-band" }, c.artist ?? ""), el("p", { class: "strip-meta" }, `${c.city ?? ""} · ${label.date}`));
  li.append(el("p", { class: "strip-stamp" }, t(main.key, main.params)));
  if (item.state.isExtraDate) li.append(el("p", { class: "strip-stamp strip-stamp-new" }, t("saleExtraDate")));
  const link = action(item, label, now);
  if (link) li.append(link);
  return li;
}

/** Section with the sale buckets, or null if there are no candidates. */
export function renderTicketStrip(concerts, { now = new Date(), favorites = new Set(), seeAll = true } = {}) {
  const groups = buildStrip(concerts, { now, favorites });
  if (groups.length === 0) return null;
  const section = el("section", { class: "ticket-strip", "aria-labelledby": "strip-title" }, el("h2", { id: "strip-title" }, t("stripTitle")));
  for (const g of groups) {
    const box = el("div", { class: "strip-group" }, el("h3", {}, t(GROUP_KEYS[g.id])));
    box.append(el("ul", { class: "strip-list" }, ...g.items.map((i) => card(i, now))));
    if (seeAll) box.append(el("a", { class: "strip-all", href: localHref(STRIP_HREF), "data-link": "" }, t("stripSeeAll")));
    section.append(box);
  }
  // BOLO-186: on the home page, subscription to the sales calendar (without selector; /entradas has it)
  if (seeAll) section.append(renderSalesSubscribe());
  return section;
}

/**
 * What the clock needs to know about the strip (BOLO-148): a signature of what it shows (groups, concerts and texts)
 * and the instants where it may change (sale steps and the moments a concert moves from "soon" to "urgent").
 */
export function stripProbe(concerts, now, favorites = new Set()) {
  const lang = currentLanguage();
  const groups = buildStrip(concerts, { now, favorites });
  const signature = JSON.stringify(groups.map((g) => [g.id, g.items.map((i) => [i.concert.slug, i.concert.date, saleTexts(i.state, now, lang)[0]?.key, saleTexts(i.state, now, lang)[0]?.params, primaryAction(i.state)])]));
  const instants = concerts.flatMap((c) => {
    const state = saleState(c, now, []);
    const left = deadlineMs(state);
    const edges = Number.isFinite(left) && left !== null ? [left - URGENT_HOURS * 3_600_000, left - SOON_DAYS * 86_400_000] : [];
    return [...keyInstants(state), ...edges];
  });
  return { signature, kind: "strip", action: "", instants };
}
