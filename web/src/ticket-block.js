// Tickets block of the concert page (BOLO-148, delivery B): state + main action, sale calendar, "Where to buy (official)"
// and "If it sells out". What is said comes from saleState (single source); this file only draws it.
// Built with createElement/textContent only; no inline style (CSP); only official https links.
import { saleTexts } from "./shared/sale-state.ts";
import { daysBetween, isPlainDate, madridToUtcMs, todayInMadrid } from "./shared/dates.ts";
import { isSafeHttpsUrl } from "./shared/safe-url.js";
import { formatDate } from "./format.ts";
import { currentLanguage, t } from "./i18n.js";
import { favorites } from "./favorites.js";
import { reminderMilestones } from "./reminders.js";
import { renderSaleAction, stateOf } from "./sale-view.js";
import { saleInput } from "./view.js";

const SVG = "http://www.w3.org/2000/svg";

function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

// One path per kind of channel (24x24, currentColor): decorative, the kind is also written as text
const ICONS = {
  ticketer: "M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z",
  venue_web: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 2c1.5 1.7 2.4 3.7 2.6 6H9.4C9.6 8.7 10.5 6.7 12 5zM5.300 13h3.100c.1 1.300.4 2.600 1 3.800A7 7 0 0 1 5.300 13zm9.300 3.800c.6-1.200.9-2.500 1-3.800h3.100a7 7 0 0 1-4.100 3.800z",
  box_office: "M3 10 5 4h14l2 6v2h-1v8H4v-8H3zm3 2v6h5v-6zm7 0v6h5v-6z",
  promoter: "M4 4h16v12H8l-4 4zm4 4v2h8V8zm0 4v1h5v-1z",
  other: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm-1 5h2v5h-2zm0 7h2v2h-2z",
};
const CHANNEL_KEYS = { ticketer: "saleChannelTicketer", venue_web: "saleChannelVenueWeb", box_office: "saleChannelBoxOffice", promoter: "saleChannelPromoter", other: "saleChannelOther" };

function icon(kind) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "sale-icon");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const path = document.createElementNS(SVG, "path");
  path.setAttribute("d", ICONS[kind] ?? ICONS.other);
  path.setAttribute("fill", "currentColor");
  svg.append(path);
  return svg;
}

const hostOf = (url) => new URL(url).hostname.replace(/^www\./, "");
const placeOf = (c) => [c.venue, c.city].filter(Boolean).join(", ");
const dateOf = (c) => c.fullDate ?? c.date;
// Accessible name that starts with the visible text and names band, place and date (WCAG 2.5.3)
const nameFor = (c, text) => t("saleActionFor", { label: text, band: c.artist ?? "", place: placeOf(c), date: dateOf(c) });

function externalLink(c, url, text, className = "") {
  const a = el("a", { href: url, rel: "noopener noreferrer", target: "_blank", "aria-label": nameFor(c, text) }, text);
  if (className) a.className = className;
  return a;
}

// Same link with another trailing slash, ?utm=... or #hash: no host/path difference that matters
function normalizeUrl(value) {
  try {
    const u = new URL(value);
    return `${u.protocol}//${u.host.toLowerCase()}${u.pathname.replace(/\/+$/, "")}`;
  } catch {
    return String(value);
  }
}

/** Links the check found broken are never offered, not even among the channels (compared normalized). */
function badUrls(c) {
  const check = c.ticketCheck;
  const bad = check?.state === "broken" || check?.state === "mismatch";
  return bad ? [c.ticketUrl, check.source].filter(Boolean).map(normalizeUrl) : [];
}

/** True when the last day of the concert is before today (Madrid): its page shows no tickets block. */
export function isConcertPast(c, now = new Date()) {
  const last = c.dateEnd ?? c.date;
  return isPlainDate(last) && daysBetween(todayInMadrid(now), last) < 0;
}

/** Channels that can be listed: https links or no link (box office); never a bad link. Unsafe URLs drop the channel. */
export function officialChannels(c) {
  const channels = Array.isArray(c.sale?.channels) ? c.sale.channels : [];
  const bad = badUrls(c);
  return channels.flatMap((ch) => {
    if (!ch || typeof ch.name !== "string" || !ch.name) return [];
    const url = ch.url ?? null;
    if (url !== null && (!isSafeHttpsUrl(url) || bad.includes(normalizeUrl(url)))) return [];
    return [{ kind: Object.hasOwn(ICONS, ch.kind) ? ch.kind : "other", name: ch.name, url, note: typeof ch.note === "string" ? ch.note : null }];
  });
}

// --- Sale data lines (step 8) -------------------------------------------------------------------------------

/** Texts under the main action: limit per person, "price may change", and when it was checked. */
export function saleMeta(c, state) {
  const out = [];
  if (state.limitPerPerson) out.push({ cls: "sale-limit", text: t("saleLimit", { count: state.limitPerPerson }) });
  if (state.priceMayVary) out.push({ cls: "sale-vary", text: t("salePriceMayVary") });
  const checked = c.sale?.checkedOn ?? c.sale?.checked_on ?? c.checkedOn;
  if (checked) out.push({ cls: "sale-checked", text: t("checkedOn", { date: formatDate(checked, currentLanguage()) }) });
  return out;
}

// --- Sale calendar (step 10) --------------------------------------------------------------------------------

const STEP_KEYS = { registration: "saleStepRegistration", presale: "saleStepPresale", general_sale: "saleStepGeneral", concert: "saleStepConcert" };
const PRESALE_KINDS = ["artist", "fan_club", "promoter", "venue", "bank", "ticketer", "other"];
const MILESTONE_OF = { registration: "registration", presale: "presale", general_sale: "on_sale" };

function stepLabel(c, step) {
  if (step.type === "presale") {
    const presale = (Array.isArray(c.sale?.presales) ? c.sale.presales : []).find((p) => p.name && p.name === step.name);
    const kind = PRESALE_KINDS.includes(presale?.kind) ? t(`saleStepKind_${presale.kind}`) : null;
    if (step.name) return kind ? t("saleStepPresaleKindNamed", { name: step.name, kind }) : t("saleStepPresaleNamed", { name: step.name });
    return t("saleStepPresale");
  }
  return t(STEP_KEYS[step.type]);
}

function stepWhen(at) {
  const [date, time] = at.split("T");
  return `${formatDate(date, currentLanguage())}${time ? `, ${time}` : ""}`;
}

const stepMs = (at) => {
  const [date, time = "00:00"] = at.split("T");
  return madridToUtcMs(date, time);
};

/** Steps to draw: "Announced" (if there is a date), then the future ones and the concert. Only when there is something to wait for. */
export function timelineSteps(c, state, now = new Date()) {
  const steps = state.nextSteps;
  if (!steps.some((s) => s.type !== "concert")) return [];
  const list = [];
  if (c.announcedOn) list.push({ type: "announced", at: c.announcedOn, name: null, url: null, past: true });
  list.push(...steps);
  // Current step: with several presales open at once, the first one (same one saleState reports); else
  // the presale that is open now, else the first one still to come (never the "announced" one)
  const ms = now.getTime();
  const open = steps.findIndex((s) => s.type === "presale" && stepMs(s.at) <= ms);
  const current = list.findIndex((s) => (open >= 0 ? s === steps[open] : s.type !== "announced"));
  return list.map((s, i) => ({ ...s, current: i === current }));
}

function reminderButton(c, step, label, now) {
  const kind = MILESTONE_OF[step.type];
  if (!kind) return null;
  const milestone = reminderMilestones(saleInput(c), now).find((m) => m.kind === kind && m.at === step.at);
  if (!milestone) return null;
  const text = t("remindButton");
  const button = el("button", { type: "button", class: "remind sale-step-remind", "aria-label": t("saleStepRemindFor", { step: label, band: c.artist ?? "", city: c.city ?? "", date: dateOf(c) }) }, text);
  button.addEventListener("click", () => import("./reminder-sheet.js").then((m) => m.openReminderSheet(c, new Date(), milestone.id)));
  return button;
}

export function renderSaleTimeline(c, state, now = new Date()) {
  const steps = timelineSteps(c, state, now);
  if (!steps.length) return null;
  const items = steps.map((step) => {
    const label = step.type === "announced" ? t("saleStepAnnounced") : stepLabel(c, step);
    const when = step.type === "announced" ? formatDate(step.at, currentLanguage()) : stepWhen(step.at);
    const li = el("li", { class: `sale-step sale-step--${step.type}${step.current ? " is-current" : ""}` });
    if (step.current) li.setAttribute("aria-current", "step");
    const title = step.url && isSafeHttpsUrl(step.url) ? externalLink(c, step.url, label, "sale-step-link") : el("span", { class: "sale-step-name" }, label);
    li.append(title, " ", el("time", { class: "sale-step-when" }, when));
    const remind = step.past ? null : reminderButton(c, step, label, now);
    if (remind) li.append(" ", remind);
    return li;
  });
  return el("ol", { class: "sale-timeline", "aria-label": t("saleCalendar") }, ...items);
}

// --- Where to buy (step 11) ---------------------------------------------------------------------------------

const NO_BUY = new Set(["cancelled", "postponed", "sold_out"]);

export function renderWhereToBuy(c, state) {
  if (NO_BUY.has(state.kind) || !state.nextSteps.length) return null;
  const channels = officialChannels(c);
  if (!channels.length && !state.buyUrl) return null;
  const id = `${c.slug ?? c.date}-donde-comprar`;
  const section = el("section", { class: "sale-where", "aria-labelledby": `${id}-t` }, el("h3", { id: `${id}-t` }, t("saleWhereToBuy")));
  if (channels.length) {
    const items = channels.map((ch) => {
      const li = el("li", { class: `sale-channel sale-channel--${ch.kind}` }, icon(ch.kind), el("span", { class: "sale-channel-kind" }, t(CHANNEL_KEYS[ch.kind])), " ");
      if (ch.url) li.append(externalLink(c, ch.url, ch.name, "sale-channel-link"), " ", el("span", { class: "sale-channel-host" }, hostOf(ch.url)));
      else li.append(el("span", { class: "sale-channel-name" }, ch.name));
      if (ch.note) li.append(" ", el("span", { class: "sale-channel-note" }, ch.note));
      return li;
    });
    section.append(el("ul", { class: "sale-channels" }, ...items));
  } else {
    // Only the official ticketUrl: one line with its domain
    section.append(el("p", { class: "sale-channel sale-channel--single" }, icon("ticketer"),
      externalLink(c, state.buyUrl, t("saleBuyAt", { host: hostOf(state.buyUrl) }), "sale-channel-link")));
  }
  section.append(el("p", { class: "sale-official-only" }, t("saleOfficialOnly")));
  return section;
}

// --- If it sells out (step 12) -----------------------------------------------------------------------------

export function renderIfSoldOut(c, state) {
  if (state.kind !== "sold_out" && state.kind !== "limited") return null;
  const id = `${c.slug ?? c.date}-si-se-agota`;
  const section = el("section", { class: "sale-soldout", "aria-labelledby": `${id}-t` }, el("h3", { id: `${id}-t` }, t("saleIfSoldOut")));
  if (state.resale) {
    const text = state.resale.name ? t("saleResaleNamed", { name: state.resale.name }) : t("saleActionResale");
    section.append(el("p", {}, externalLink(c, state.resale.url, text, "sale-resale")));
  }
  if (c.bandSlug && c.artist) {
    const follow = el("button", { type: "button", class: "sale-follow", "aria-label": t("saleFollowFor", { band: c.artist, city: c.city ?? "", date: dateOf(c) }) }, t("remindFollow", { band: c.artist }));
    const said = el("span", { class: "sale-follow-status", role: "status" });
    follow.addEventListener("click", () => {
      const result = favorites.add(c.bandSlug);
      said.textContent = result?.ok === false ? t("favoritesLimit") : t("remindFollowed", { band: c.artist });
    });
    section.append(el("p", {}, follow, " ", said));
  }
  section.append(el("ul", { class: "sale-tips" }, ...["saleTipCard", "saleTipStrangers", "saleTipNominal"].map((key) => el("li", {}, t(key)))));
  return section;
}

// --- The block (step 9) --------------------------------------------------------------------------------------

/**
 * Tickets block of the concert page. `priceNode` (already built by the card) goes next to the main action.
 * Returns the <section>; sale-clock rebuilds it by calling this again with the new time.
 */
export function renderTicketsBlock(c, { now = new Date(), priceNode = null } = {}) {
  const state = stateOf(c, now);
  const id = `${c.slug ?? c.date}-entradas`;
  const section = el("section", { class: "tickets-block", id, "aria-labelledby": `${id}-t` }, el("h2", { id: `${id}-t` }, t("tickets")));
  // State line: badges as text, then the lines of saleTexts (never aria-live: the clock announces changes once)
  const lines = saleTexts(state, now, currentLanguage()).map((x) => t(x.key, x.params));
  const status = el("p", { class: "sale-state" });
  if (state.kind !== "cancelled" && state.kind !== "postponed" && (state.isNew || state.isExtraDate)) {
    status.append(el("span", { class: "sale-badge" }, t(state.isExtraDate ? "saleExtraDate" : "saleNew")), " ");
  }
  status.append(lines.join(" · "));
  section.append(status);
  const off = state.kind === "cancelled" || state.kind === "postponed";
  if (off) return section;
  const action = renderSaleAction(c, state, { now, anchor: id, className: "tickets sale-large", pageLink: false, id: `${id}-main` });
  if (action) section.append(el("p", { class: "sale-main" }, action));
  if (priceNode) section.append(el("p", { class: "sale-price" }, priceNode));
  const meta = saleMeta(c, state);
  if (meta.length) section.append(el("ul", { class: "sale-meta" }, ...meta.map((m) => el("li", { class: m.cls }, m.text))));
  for (const part of [renderSaleTimeline(c, state, now), renderWhereToBuy(c, state), renderIfSoldOut(c, state)]) if (part) section.append(part);
  return section;
}
