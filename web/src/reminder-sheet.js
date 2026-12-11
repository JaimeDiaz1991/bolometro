// "Remind me" sheet (BOLO-149): puts the sale milestones in the user's own calendar. No account, nothing stored.
// Loaded with import() when the button is pressed, so it does not weigh on the initial bundle.
import { buildReminderIcs, googleReminderUrl, reminderFilename } from "./ics.js";
import { reminderMilestones } from "./reminders.js";
import { favorites } from "./favorites.js";
import { track } from "./analytics.js";
import { t } from "./i18n.js";
import { initSheet, openSheet } from "./native-ui.js";
import { fileDownloader } from "./render.js";
import { renderSalePrep, sellerName } from "./sale-prep.js";

function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
  node.append(...children);
  return node;
}

/** Concert in the shape saleState reads (the front uses camelCase and keeps the sale as `sale`). */
export function saleInput(c) {
  return { date: c.date, date_end: c.dateEnd, time: c.time, status: c.status, history: c.history, ticket_url: c.ticketUrl, sale: c.sale, slug: c.slug, city: c.city };
}

export function concertMilestones(c, now = new Date()) {
  return reminderMilestones(saleInput(c), now, { artist: c.artist ?? "", city: c.city ?? "", t });
}

const limitText = (n) => t("remindLimit", { count: n });
const kindLabel = (m) => t(m.kind === "registration" ? "remindKindRegistration" : m.kind === "presale" ? "remindKindPresale" : "remindKindOnSale");

function whenText(m) {
  const [date, time] = m.at.split("T");
  return `${date} ${time}`;
}

/**
 * Opens the sheet. `opener` gets the focus back on close (native-ui does it).
 * `milestoneId` (optional, e.g. "venta" or "preventa-1"): only that milestone starts checked; the rest stay listed, unchecked.
 */
export function openReminderSheet(c, now = new Date(), milestoneId = null) {
  const milestones = concertMilestones(c, now);
  if (!milestones.length) return null;
  const id = `${c.slug ?? c.date}-avisame`;
  document.getElementById(id)?.remove();
  const title = el("h2", { id: `${id}-titulo`, class: "remind-title" }, t("remindTitle", { artist: c.artist ?? "", city: c.city ?? "" }));
  const boxes = milestones.map((m, i) => {
    const input = el("input", { type: "checkbox", id: `${id}-${i}`, checked: "" });
    input.checked = milestoneId === null || !milestones.some((x) => x.id === milestoneId) || m.id === milestoneId;
    if (!input.checked) input.removeAttribute("checked");
    return { m, input, label: el("label", { for: `${id}-${i}` }, `${kindLabel(m)}${m.name ? ` ${m.name}` : ""}: ${whenText(m)}`) };
  });
  const fieldset = el("fieldset", { class: "remind-list" }, el("legend", {}, t("remindWhat")),
    ...boxes.map((b) => el("p", {}, b.input, b.label)));
  const selected = () => boxes.filter((b) => b.input.checked).map((b) => b.m);
  const status = el("p", { role: "status", class: "remind-status" });
  const add = el("button", { type: "button", class: "remind-ics" }, t("remindAddCalendar"));
  const googles = el("ul", { class: "remind-google" });
  const refresh = () => {
    const chosen = selected();
    add.disabled = chosen.length === 0;
    googles.replaceChildren(...chosen.map((m) => {
      const a = el("a", { href: googleReminderUrl(m, { limitText }), target: "_blank", rel: "noopener noreferrer", "data-kind": m.kind }, t("remindGoogle", { kind: kindLabel(m) }));
      a.addEventListener("click", () => track("reminder_add", { channel: "google", milestone: m.kind }));
      return el("li", {}, a);
    }));
  };
  for (const b of boxes) b.input.addEventListener("change", refresh);
  add.addEventListener("click", () => {
    const chosen = selected();
    if (!chosen.length) return;
    fileDownloader.download(reminderFilename(c.artist ?? ""), buildReminderIcs(chosen, { artist: c.artist ?? "", slug: c.slug ?? "", now, limitText }));
    for (const m of chosen) track("reminder_add", { channel: "ics", milestone: m.kind });
  });
  const follow = c.bandSlug
    ? el("button", { type: "button", class: "remind-follow" }, t("remindFollow", { band: c.artist ?? "" }))
    : null;
  follow?.addEventListener("click", () => {
    favorites.add(c.bandSlug);
    status.textContent = t("remindFollowed", { band: c.artist ?? "" });
    track("reminder_add", { channel: "follow", milestone: milestones[0].kind });
  });
  const limit = milestones.map((m) => m.limit).find(Boolean) ?? null;
  const close = el("button", { type: "button", class: "sheet-close", "data-sheet-close": "" }, t("close"));
  const dialog = el("dialog", { id, class: "sheet remind-sheet", "aria-labelledby": `${id}-titulo` },
    el("div", { class: "sheet-body" }, title, fieldset, add, googles, ...(follow ? [follow, el("p", { class: "remind-note" }, t("remindFollowNote"))] : []),
      status, el("p", { class: "remind-note" }, t("remindNote")), renderSalePrep({ limit, seller: sellerName(c) }), close));
  refresh();
  document.body.append(dialog);
  initSheet(dialog);
  openSheet(dialog);
  return dialog;
}
