// BOLO-97: anonymous Core Web Vitals (LCP, INP, CLS) measurement, only with consent (consent.js).
// The `web-vitals` library is loaded with a dynamic import() only with consent: it is not on the critical path.
// Limitation: in a SPA everything is attributed to the route of the initial load; soft navigations are not measured separately.
import { hasVitalsConsent } from "./consent.js";
import { ACCESSIBILITY_PATH, CONCERT_SEGMENT, PRIVACY_PATH, SALES_PATH, stripLangPrefix } from "./shared/paths.ts";

export const VITALS_URL = "/api/vitals";
// Read when the module loads: consent (and the report) may arrive after navigating inside the app
const ENTRY_PATH = globalThis.location?.pathname ?? "/";
const NAVS = ["navigate", "reload", "back-forward", "prerender"];
const LCP_PHASES = [["ttfb", "timeToFirstByte"], ["load-delay", "resourceLoadDelay"], ["load-time", "resourceLoadDuration"], ["render-delay", "elementRenderDelay"]];
const INP_PHASES = [["input-delay", "inputDelay"], ["processing", "processingDuration"], ["presentation-delay", "presentationDelay"]];

let started = false;
export const _resetVitalsForTests = () => { started = false; };

/** Route without language and with slugs replaced: a page identifier is never sent. */
export function normalizeRoute(pathname) {
  const path = stripLangPrefix(pathname).path.replace(/\/+$/, "") || "/";
  if (path === "/") return "/";
  const page = path.match(/^\/([^/]+)\/[^/]+$/);
  if (page && ["bands", "styles", CONCERT_SEGMENT].includes(page[1])) return `/${page[1]}/:slug`;
  return ["/favorites", "/metrics", ACCESSIBILITY_PATH, PRIVACY_PATH, SALES_PATH].includes(path) ? path : "other";
}

/** By screen width, not by user agent. */
export function deviceClass() {
  try {
    return window.matchMedia("(max-width: 767px)").matches ? "mobile" : "desktop";
  } catch {
    return "desktop";
  }
}

// Longest phase (an enumeration, never free text)
function dominant(phases, attribution) {
  let best = null;
  let max = -1;
  for (const [label, key] of phases) {
    const value = Number(attribution?.[key]);
    if (Number.isFinite(value) && value > max) [best, max] = [label, value];
  }
  return best;
}

/** web-vitals metric -> POST /api/vitals body (enumerations only), or null if it is not measured. */
export function toPayload(metric, pathname, device) {
  if (!["LCP", "INP", "CLS"].includes(metric?.name)) return null;
  const payload = { name: metric.name, value: metric.value, rating: metric.rating, route: normalizeRoute(pathname), device };
  if (NAVS.includes(metric.navigationType)) payload.nav = metric.navigationType;
  const attr = {};
  if (metric.name === "LCP") {
    const phase = dominant(LCP_PHASES, metric.attribution);
    if (phase) attr.phase = phase;
    const tag = String(metric.attribution?.lcpEntry?.element?.tagName ?? "").toLowerCase();
    if (tag) attr.element = tag === "img" ? "img" : ["p", "h1", "h2", "h3", "span", "a", "div"].includes(tag) ? "text" : "other";
  } else if (metric.name === "INP") {
    const phase = dominant(INP_PHASES, metric.attribution);
    if (phase) attr.phase = phase;
  }
  if (Object.keys(attr).length) payload.attr = attr;
  return payload;
}

// sendBeacon if available (survives closing the tab); otherwise fetch with keepalive
function defaultSend(payload) {
  const body = JSON.stringify(payload);
  if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
    if (navigator.sendBeacon(VITALS_URL, new Blob([body], { type: "application/json" }))) return;
  }
  fetch(VITALS_URL, { method: "POST", body, keepalive: true, credentials: "omit", headers: { "content-type": "application/json" } })?.catch?.(() => {});
}

/** Starts measuring once, and only with consent. Returns true if it started. */
export async function startVitals({ load = () => import("web-vitals/attribution"), send = defaultSend, pathname, device } = {}) {
  if (started || !hasVitalsConsent()) return false;
  started = true;
  try {
    const lib = await load();
    const report = (metric) => {
      try {
        if (!hasVitalsConsent()) return; // consent withdrawn: nothing leaves the browser
        const payload = toPayload(metric, pathname ?? ENTRY_PATH, device ?? deviceClass());
        if (payload) send(payload);
      } catch {
        // never breaks the page
      }
    };
    lib.onLCP(report);
    lib.onINP(report);
    lib.onCLS(report);
    return true;
  } catch {
    started = false;
    return false;
  }
}
