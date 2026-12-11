// Single clock for the sale rows (BOLO-148). /api/concerts is cached until midnight and sales open at a given
// minute, so the page must notice by itself that a row changed. Rules (they fix the previous attempt):
//  - ONE pending setTimeout for the whole page, aimed at the next key instant of all the registered rows;
//  - when it fires, the rows whose state changed are REBUILT (even if they had no stamp before or have none now),
//    the next timer is set and ONE aggregated announcement is made in #filter-announcer;
//  - `unregisterAll()` (called before each repaint of a list) cancels the timer: nothing leaks;
//  - nodes that are no longer in the document are dropped; coming back to the tab re-checks.
import { announcer } from "./filter-bar.js";
import { currentLanguage, t } from "./i18n.js";
import { isPlainDate, isPlainTime, madridToUtcMs } from "./shared/dates.ts";
import { primaryAction, saleTexts } from "./shared/sale-state.ts";
import { stateOf } from "./sale-view.js";

const MAX_DELAY_MS = 2 ** 31 - 1; // setTimeout overflows above this
const MARGIN_MS = 250; // never wake up a hair before the instant
const DAY_MS = 86_400_000;

/** @type {Map<Element, { concert: object, siblings: object[], build: (now: Date) => Element, signature: string, kind: string, action: string }>} */
const entries = new Map();
let timer = null;
let listening = false;

const atMs = (value) => {
  const [date = "", time = ""] = String(value ?? "").split("T");
  return isPlainDate(date) && isPlainTime(time) ? madridToUtcMs(date, time) : null;
};

/** Instants (ms) at which what the row says can change: sale steps, end of presale and the day-boundary texts (not the concert itself). */
export function keyInstants(state) {
  const times = [state.opensAt, state.closesAt, state.registrationEndsAt, ...state.nextSteps.filter((s) => s.type !== "concert").map((s) => s.at)];
  const out = [];
  for (const value of times) {
    const ms = atMs(value);
    if (ms === null) continue;
    out.push(ms);
    // "on sale on <date>" turns into "tomorrow" 24 h before and into "today" at midnight
    out.push(ms - DAY_MS, madridToUtcMs(String(value).slice(0, 10), "00:00"));
  }
  return out;
}

function snapshot(c, siblings, now, probe) {
  if (probe) return probe(now); // blocks that are not one concert (the strip): they say their own signature and instants
  const state = stateOf(c, now, siblings);
  const [main] = saleTexts(state, now, currentLanguage());
  const action = primaryAction(state);
  const signature = JSON.stringify([state.kind, action, main?.key, main?.params, state.isNew, state.isExtraDate, state.buyUrl, state.resale?.url, state.nextSteps.map((x) => [x.type, x.at, x.name])]);
  return { signature, kind: state.kind, action, instants: keyInstants(state) };
}

/** Arms the single timer for the registered rows (call it once after registering a batch). */
export function start() {
  clearTimeout(timer);
  timer = null;
  const now = Date.now();
  let next = Infinity;
  for (const entry of entries.values()) {
    for (const ms of entry.instants) if (ms > now && ms < next) next = ms;
  }
  if (next === Infinity) return;
  if (!listening && typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisible);
    listening = true;
  }
  timer = setTimeout(check, Math.min(Math.max(next - now + MARGIN_MS, MARGIN_MS), MAX_DELAY_MS));
}

function onVisible() {
  if (document.visibilityState === "visible" && entries.size) check();
}

/** Same text twice is not announced by screen readers: clear it and put it back in a microtask. */
function announce(text) {
  const region = announcer();
  if (region.textContent === text) {
    region.textContent = "";
    queueMicrotask(() => { region.textContent = text; });
  } else region.textContent = text;
}

/** Where the focus is inside `node` (id, or position among its descendants), so it can be given back after a repaint. */
function focusKey(node) {
  const active = typeof document === "undefined" ? null : document.activeElement;
  if (!active || active === document.body || !node.contains(active)) return null;
  return { id: active.id, tag: active.tagName, index: active === node ? -1 : Array.from(node.querySelectorAll("*")).indexOf(active) };
}

/** Focus on the equivalent control of the new row: same id, same position and tag, or the row itself (tabindex -1). */
function restoreFocus(next, { id, tag, index }) {
  const byId = id ? next.querySelector(`#${CSS.escape(id)}`) : null;
  const byPosition = index >= 0 ? next.querySelectorAll("*")[index] : null;
  const target = byId ?? (byPosition?.tagName === tag ? byPosition : null) ?? next;
  if (target === next && !next.hasAttribute("tabindex")) next.setAttribute("tabindex", "-1");
  target.focus({ preventScroll: true });
}

/** Rebuilds the rows that changed, re-arms the single timer and announces once. */
export function check() {
  clearTimeout(timer); // it may be called by hand or by visibilitychange while a timer is pending
  timer = null;
  const now = new Date();
  let changes = 0;
  for (const [node, entry] of Array.from(entries)) { // a copy: the map changes inside the loop
    if (!node.isConnected) { entries.delete(node); continue; }
    const fresh = snapshot(entry.concert, entry.siblings, now, entry.probe);
    if (fresh.signature === entry.signature) continue;
    const next = entry.build(now);
    const focus = focusKey(node);
    node.replaceWith(next);
    if (focus) restoreFocus(next, focus);
    entries.delete(node);
    entries.set(next, { ...entry, ...fresh });
    if (fresh.kind !== entry.kind || fresh.action !== entry.action) changes += 1;
  }
  if (changes) announce(t("saleClockAnnounce", { count: changes }));
  start();
}

/**
 * Registers a row. `build(now)` must return the new row (the clock does not register it again: it keeps the entry).
 * It does not arm the timer (call `start()` after the batch) nor announce anything: the first paint is silent.
 */
export function register(node, { concert, siblings = [], build, probe }) {
  const now = new Date();
  const first = snapshot(concert, siblings, now, probe);
  entries.set(node, { concert, siblings, build, probe, ...first });
}

/** Forgets every row and cancels the timer (call it before repainting a list). */
export function unregisterAll() {
  entries.clear();
  clearTimeout(timer);
  timer = null;
  if (listening) {
    document.removeEventListener("visibilitychange", onVisible);
    listening = false;
  }
}

export const pendingRows = () => entries.size;
