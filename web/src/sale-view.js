// Sale state in the DOM (BOLO-148): the stamp of a row and its main action. Built with createElement/textContent only.
// What is said and which action is the main one comes from saleState (single source); this file only draws it.
import { ACTION_KEYS, primaryAction, saleState, saleTexts } from "./shared/sale-state.ts";
import { concertPath } from "./shared/paths.ts";
import { trackTicketClick } from "./analytics.js";
import { currentLanguage, localHref, t } from "./i18n.js";
import { reminderMilestones } from "./reminders.js";
import { saleInput } from "./view.js";

function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

/** State of a concert of the view model. `siblings` are already in saleInput shape (computed once per list). */
export function stateOf(c, now = new Date(), siblings = []) {
  return saleState(saleInput(c), now, siblings);
}

// These kinds are already said by the status label (when there is one) or by the action itself
const STATUS_KINDS = new Set(["cancelled", "postponed", "sold_out", "free"]);
const SILENT_KINDS = new Set(["on_sale", "unknown"]);

/**
 * Stamp of the row: one line of text (+ "New" / "New date" as text, never only color). null if there is nothing to add.
 * `statusShown`: the row already has a status label for cancelled, postponed, sold out and free.
 * It is NOT a live region: changes are announced once, in aggregate, by sale-clock.
 */
export function renderSaleStamp(state, now = new Date(), { statusShown = false } = {}) {
  const quiet = SILENT_KINDS.has(state.kind) || (statusShown && STATUS_KINDS.has(state.kind));
  const parts = [];
  if (state.kind !== "cancelled" && state.kind !== "postponed" && (state.isNew || state.isExtraDate)) {
    parts.push(el("span", { class: "sale-badge" }, t(state.isExtraDate ? "saleExtraDate" : "saleNew")));
  }
  if (!quiet) {
    const [main] = saleTexts(state, now, currentLanguage());
    if (main) parts.push(t(main.key, main.params));
  }
  if (!parts.length) return null;
  const stamp = el("span", { class: "sale-stamp" });
  parts.forEach((part, i) => stamp.append(...(i ? [" ", part] : [part])));
  stamp.setAttribute("title", stamp.textContent); // one line with an ellipsis: the full text stays in the DOM and in the tooltip
  return stamp;
}

function nameFor(c, text, { labelKey = "saleActionFor", place } = {}) {
  return t(labelKey, { label: text, band: c.artist ?? "", place: place ?? [c.venue, c.city].filter(Boolean).join(", "), date: c.fullDate ?? c.date });
}

/** "Remind me" button (BOLO-149): only with future sale milestones; the sheet loads on demand. */
export function remindButton(c, anchor, { className = "remind", id = `${anchor}-avisame-btn`, now = new Date(), labelKey, place } = {}) {
  const input = { date: c.date, date_end: c.dateEnd, time: c.time, status: c.status, history: c.history, ticket_url: c.ticketUrl, sale: c.sale };
  if (!reminderMilestones(input, now).length) return null;
  const text = t("remindButton");
  const attrs = { type: "button", class: className, id, "aria-label": labelKey ? nameFor(c, text, { labelKey, place }) : t("remindButtonFor", { band: c.artist ?? "", city: c.city ?? "", date: c.fullDate ?? c.date }) };
  const button = el("button", attrs, text);
  button.addEventListener("click", () => import("./reminder-sheet.js").then((m) => m.openReminderSheet(c)));
  return button;
}

/**
 * Main sale action of a concert, or null. By kind of action (primaryAction):
 * register / presale / buy -> external link; remind -> button that opens the sheet (link to the concert page if there are
 * no milestones, never a dead button); resale -> secondary official-resale link; sold out without resale -> plain text.
 * Options: className (base class, default "tickets"), anchor, now, withPrice, track, pageLink, labelKey, place, id.
 */
export function renderSaleAction(c, state, options = {}) {
  const { className = "tickets", anchor = c.slug ?? c.date, now = new Date(), withPrice = false, track = true, pageLink = true, labelKey, place } = options;
  const named = { labelKey, place };
  const link = (url, text, secondary, tracked) => {
    const a = el("a", { href: url, rel: "noopener noreferrer", target: "_blank", class: secondary ? `${className} secondary` : className, "aria-label": nameFor(c, text, named) }, text);
    if (tracked && track) a.addEventListener("click", trackTicketClick);
    return a;
  };
  const action = primaryAction(state);
  if (action === "register") return link(state.registrationUrl, t(ACTION_KEYS.register), false, true);
  if (action === "presale") return link(state.presaleUrl ?? state.buyUrl, t(ACTION_KEYS.presale), false, true);
  if (action === "buy") {
    // Never a dangling separator: the amount is only appended when there is one
    const text = withPrice && c.price?.text ? t("featuredTickets", { price: c.price.text }) : t(ACTION_KEYS.buy);
    return link(state.buyUrl, text, false, true);
  }
  if (action === "resale") return link(state.resale.url, t(ACTION_KEYS.resale), true, false);
  if (action === "remind") {
    const button = remindButton(c, anchor, { className: className === "tickets" ? "remind" : `remind ${className}`, id: options.id ?? `${anchor}-avisame-main`, now, labelKey: labelKey ?? "saleActionFor", place });
    if (button) return button;
    if (!pageLink || !c.slug) return null;
    const text = t("concertPage");
    return el("a", { href: localHref(concertPath(c.slug)), "data-link": "", class: className === "tickets" ? "concert-link" : className, "aria-label": nameFor(c, text, named) }, text);
  }
  if (state.kind === "sold_out") return el("span", { class: `${className} secondary sold-out` }, t("ticketsSoldOut"));
  return null;
}
