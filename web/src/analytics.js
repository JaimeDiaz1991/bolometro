// Favorites analytics. Always a local DOM event + optional hook (no slug in them).
// Only with explicit consent (consent.js) the event is also sent, anonymously, to POST /api/events.
import { hasConsent, SESSION_KEY, VISITED_KEY } from "./consent.js";
import { favorites } from "./favorites.js";
import { stripLangPrefix } from "./shared/paths.ts";

export const EVENTS = [
  "favorite_add", "favorite_remove", "favorite_undo", "favorites_view", "favorites_filter_toggle", "ticket_click_from_favorites", "reminder_add",
];
export const SOURCES = ["band", "concert", "directory", "favorites"];
export const EVENTS_URL = "/api/events";
export { SESSION_KEY };

// Internal name -> name sent to the server (the one in the ticket)
const WIRE_NAMES = {
  favorite_add: "favorite_added",
  favorite_remove: "favorite_removed",
  favorite_undo: "favorite_undo",
  favorites_view: "favorites_page_viewed",
  favorites_filter_toggle: "favorites_filter_toggled",
  ticket_click_from_favorites: "ticket_click_from_favorites",
  reminder_add: "reminder_add",
};
const BAND_EVENTS = ["favorite_add", "favorite_remove", "favorite_undo"];
const SLUG_PATTERN = /^[a-z0-9-]{1,100}$/;

// Fire and forget: a failure never breaks the page
function send(payload) {
  try {
    const result = fetch(EVENTS_URL, { method: "POST", body: JSON.stringify(payload), keepalive: true, credentials: "omit" });
    result?.catch?.(() => {});
  } catch {
    // ignored
  }
}

/** `props`: source (one of SOURCES), slug (band events only), undoOf ("add" | "remove", undo only). */
export function track(name, props = {}) {
  if (!EVENTS.includes(name)) return;
  const detail = { name };
  if (SOURCES.includes(props.source)) detail.source = props.source;
  try {
    document.dispatchEvent(new CustomEvent("bolometro:analytics", { detail }));
    window.bolometroAnalytics?.(detail);
  } catch {
    // A failing hook must never break the page
  }
  try {
    if (!hasConsent()) return;
    const payload = { name: WIRE_NAMES[name], favorites_count: Math.min(favorites.list().length, 200) };
    if (detail.source) payload.source = detail.source;
    if (name === "reminder_add") {
      // Aggregate only: channel and milestone, never the band
      if (!["ics", "google", "follow"].includes(props.channel) || !["registration", "presale", "on_sale"].includes(props.milestone)) return;
      payload.channel = props.channel;
      payload.milestone = props.milestone;
    }
    if (BAND_EVENTS.includes(name)) {
      if (!SLUG_PATTERN.test(props.slug ?? "")) return;
      payload.band_id = props.slug;
      if (name === "favorite_undo") {
        if (props.undoOf !== "add" && props.undoOf !== "remove") return;
        payload.undo_of = props.undoOf;
      }
    }
    send(payload);
  } catch {
    // ignored
  }
}

/** Click on "Buy tickets": only counts on the favorites page or with the "only favorites" filter on. */
export function trackTicketClick() {
  const onFavorites = stripLangPrefix(location.pathname).path.replace(/\/+$/, "") === "/favorites" || new URLSearchParams(location.search).get("fav") === "1";
  if (onFavorites) track("ticket_click_from_favorites");
}

/** One `visit` per session, with consent: whether the browser had been here before and how many favorites it has. */
export function trackVisit() {
  try {
    if (!hasConsent() || sessionStorage.getItem(SESSION_KEY)) return;
    const returning = localStorage.getItem(VISITED_KEY) === "1";
    sessionStorage.setItem(SESSION_KEY, "1");
    localStorage.setItem(VISITED_KEY, "1");
    send({ name: "visit", returning, favorites_count: Math.min(favorites.list().length, 200) });
  } catch {
    // ignored
  }
}
