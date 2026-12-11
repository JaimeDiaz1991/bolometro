// API data -> view model (pure, no DOM). Other renderers can reuse it.
import { daysUntil, formatDate, formatDateParts, formatDateRange, formatPrice, todayMadrid } from "./format.ts";
import { t } from "./i18n.js";
import { isSafeHttpsUrl } from "./shared/safe-url.js";
import { sourceHost, sourceKind } from "./source-kind.js";
import { isPriceFresh, staleness } from "./staleness.js";

const isHttps = isSafeHttpsUrl;

// Multi-day event: "29 abr - 1 may" (+ "day to be confirmed" note when the performance day is unknown)
const isRange = (c) => typeof c.date_end === "string" && c.date_end > c.date;
const isUnconfirmed = (c) => isRange(c) && c.date_confirmed === false;
function rangeText(c, locale) {
  const range = formatDateRange(c.date, c.date_end, locale);
  return isUnconfirmed(c) ? `${range} \u00b7 ${t("dateTbc", { lng: locale })}` : range;
}

// "date · [time] · [Doors HH:MM] · [Time to be confirmed, only without time or doors]"; the texts follow `locale` too
function when(c, locale) {
  const parts = [isRange(c) ? rangeText(c, locale) : formatDate(c.date, locale)];
  if (c.time) parts.push(c.time);
  if (c.doors) parts.push(t("doors", { time: c.doors, lng: locale }));
  if (!c.time && !c.doors) parts.push(t("timeTbc", { lng: locale }));
  return parts.join(" · ");
}

// "[time] · [Doors HH:MM] · [Time to be confirmed]": the same as `when` without the date
function timeInfo(c, locale) {
  const parts = [];
  if (isRange(c)) parts.push(rangeText(c, locale));
  if (c.time) parts.push(c.time);
  if (c.doors) parts.push(t("doors", { time: c.doors, lng: locale }));
  if (!c.time && !c.doors) parts.push(t("timeTbc", { lng: locale }));
  return parts.join(" · ");
}

// The next concert is the one with the earliest date >= today (the order of the list is not assumed)
function nextDate(concerts, today) {
  // A cancelled or postponed concert is not "next"
  const upcoming = (concerts ?? []).filter((c) => !isOff(normalizeStatus(c.status)))
    .map((c) => c.date).filter((d) => d >= today).sort();
  return upcoming[0] ?? null;
}

// status value -> i18n key (no keys built by concatenation)
export const STATUS_KEYS = {
  confirmed: "statusConfirmed",
  sold_out: "statusSoldOut",
  cancelled: "statusCancelled",
  postponed: "statusPostponed",
  venue_changed: "statusVenueChanged",
  free: "statusFree",
};
const normalizeStatus = (value) => (Object.hasOwn(STATUS_KEYS, value) ? value : null);
// A link that the automatic check found broken or pointing to another concert is never shown
// (accepts the state as a string or the whole ticket_check object)
const isBadLink = (check) => {
  const state = check !== null && typeof check === "object" ? check.state : check;
  return state === "broken" || state === "mismatch";
};
const isOff = (status) => status === "cancelled" || status === "postponed";

/** Text of the status badge; venue_changed adds the previous venue as visible text (not only color). */
export function statusText(c) {
  const label = c.statusLabel ?? t(STATUS_KEYS[c.status]);
  return c.status === "venue_changed" && c.previousVenue ? `${label} \u00b7 ${t("statusVenueChangedFrom", { venue: c.previousVenue })}` : label;
}

/**
 * Rule for the tickets link: null (show nothing) or { kind: "buy" | "soldOut", url }.
 * Cancelled/postponed: no link; sold out: secondary link; otherwise the normal one.
 */
export function ticketAction(concert) {
  const url = concert.ticketUrl;
  if (!isHttps(url) || isOff(concert.status) || isBadLink(concert.ticketCheck)) return null;
  return { kind: concert.status === "sold_out" ? "soldOut" : "buy", url };
}

// A price needs its source and a recent checked_on; otherwise it is unknown ("Price to be confirmed")
const trustedPrice = (price, today) =>
  price && isHttps(price.source) && isPriceFresh(price.checked_on, today) ? price : null;

const COUNTDOWN_DAYS = 30; // the countdown only shows when fewer days than this are left

export function toViewModel(data, locale, today = todayMadrid()) {
  const next = nextDate(data.concerts, today);
  let nextTaken = false; // two concerts on the same day: only the first one is "next"
  return {
    artist: data.artist ?? "",
    updated: data.updated_on ?? "",
    sources: (data.sources ?? [])
      .filter(isHttps)
      .map((url) => ({ url, text: url.slice("https://".length) })),
    concerts: (data.concerts ?? []).map((c) => {
      const status = normalizeStatus(c.status);
      const isNext = c.date === next && !nextTaken && !isOff(status);
      if (isNext) nextTaken = true;
      // Last change of the history (most recent first); without history, the check date
      const updatedOn = (Array.isArray(c.history) && c.history[0]?.on) || c.checked_on || null;
      const days = isNext ? daysUntil(c.date, today) : null;
      return {
      slug: c.slug ?? null,
      date: c.date,
      dateEnd: isRange(c) ? c.date_end : null,
      dateConfirmed: !isUnconfirmed(c),
      fullDate: isRange(c) ? rangeText(c, locale) : formatDate(c.date, locale),
      dateParts: isRange(c)
        ? { ...formatDateParts(c.date, locale), weekday: `\u2013 ${formatDateRange(c.date_end, c.date_end, locale).split(" \u2013 ")[0]}` }
        : formatDateParts(c.date, locale),
      isNext,
      daysTo: days,
      daysLeft: days !== null && days < COUNTDOWN_DAYS ? days : null,
      timeInfo: timeInfo(c, locale),
      when: when(c, locale),
      time: c.time ?? null,
      doors: c.doors ?? null,
      artist: c.band?.name ?? data.artist ?? "",
      bandSlug: c.band?.slug ?? null,
      timePending: !c.time || isUnconfirmed(c),
      city: c.city,
      lat: Number.isFinite(c.lat) ? c.lat : null,
      lon: Number.isFinite(c.lon) ? c.lon : null,
      area: c.area ?? null,
      venue: c.venue,
      notes: c.notes ?? null,
      sale: c.sale ?? null,
      // BOLO-148: what saleState needs (new/extra date badges, availability checks, reason for no link)
      band: c.band ? { name: c.band.name ?? null, slug: c.band.slug ?? null } : null,
      announcedOn: c.announced_on ?? null,
      ticketCheck: c.ticket_check && typeof c.ticket_check === "object" ? c.ticket_check : null,
      ticketNote: c.ticket_note ?? null,
      festival: c.festival ?? null,
      ticketUrl: isHttps(c.ticket_url) && !isBadLink(c.ticket_check?.state) ? c.ticket_url : null,
      status,
      // Free, cancelled and postponed concerts show no price
      price: status === "free" || isOff(status) ? null : formatPrice(trustedPrice(c.price, today), locale),
      statusLabel: status ? t(STATUS_KEYS[status], { lng: locale }) : null,
      previousVenue: status === "venue_changed" && typeof c.previous_venue === "string" ? c.previous_venue : null,
      updatedOn,
      updatedOnText: updatedOn ? formatDate(updatedOn, locale) : null,
      history: Array.isArray(c.history) ? c.history : [],
      source: isHttps(c.source) && sourceHost(c.source) ? c.source : null,
      sourceHost: sourceHost(c.source),
      sourceKind: sourceKind(c.source),
      checkedOn: c.checked_on ?? null,
      checkedOnText: c.checked_on ? formatDate(c.checked_on, locale) : null,
      staleness: staleness(c.checked_on, today),
      };
    }),
  };
}

/**
 * Concert of the view model in the shape saleState reads (BOLO-148). A link that the check found broken is never
 * passed on: `ticketUrl` is already null in the view model and `ticket_check` also keeps it out of the channels.
 */
export function saleInput(c) {
  return {
    slug: c.slug, date: c.date, date_end: c.dateEnd, time: c.time, status: c.status, city: c.city, history: c.history,
    ticket_url: c.ticketUrl, ticket_check: c.ticketCheck, ticket_note: c.ticketNote, announced_on: c.announcedOn,
    band: c.band ?? (c.bandSlug ? { slug: c.bandSlug, name: c.artist } : null), sale: c.sale,
  };
}

/** Poster row number with 2 digits: 7 -> "07". */
export function rowNumber(n) {
  return String(n).padStart(2, "0");
}

/** Short price for mobile (the formatted text); "price to be confirmed" if unknown; null when free. */
export function priceShort(c) {
  if (c.price?.text) return c.price.text;
  if (c.status === "free") return null;
  return t("pricePending");
}
