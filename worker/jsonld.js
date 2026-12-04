// schema.org JSON-LD MusicEvent (+ Offer) of an already sanitized concert (sanitizeConcert). Pure, nothing invented.
import { isHttps, normalizePrice } from "./concerts.js";

const PRICE_STALE_AFTER_DAYS = 14; // same as web/src/staleness.js and src/ticketing.py
const SCHEMA = "https://schema.org/";

const days = (iso) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;
const isFresh = (checkedOn, today) => days(today) - days(checkedOn) <= PRICE_STALE_AFTER_DAYS;

const madrid = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Madrid", timeZoneName: "longOffset" });

// Europe/Madrid offset ("+01:00") at the local instant `date` `time`
function madridOffset(date, time) {
  const wall = Date.parse(`${date}T${time}:00Z`);
  const at = (ms) => madrid.formatToParts(new Date(ms)).find((p) => p.type === "timeZoneName").value.replace("GMT", "") || "+00:00";
  const parse = (o) => (o[0] === "-" ? -1 : 1) * (Number(o.slice(1, 3)) * 60 + Number(o.slice(4, 6)));
  // Two passes: the offset depends on the UTC instant, which depends on the offset
  const first = at(wall - parse(at(wall)) * 60_000);
  return at(wall - parse(first) * 60_000);
}

const dateTime = (date, time) => (time ? `${date}T${time}:00${madridOffset(date, time)}` : date);

function buildOffers(c, today) {
  if (!isHttps(c.ticket_url) || c.status === "cancelled" || c.status === "postponed") return undefined;
  const price = normalizePrice(c.price);
  const verified = price && isFresh(price.checked_on, today) ? price : null;
  const common = { url: c.ticket_url, availability: `${SCHEMA}${c.status === "sold_out" ? "SoldOut" : "InStock"}` };
  if (c.status === "free") return { "@type": "Offer", ...common, price: 0, priceCurrency: "EUR" };
  if (!verified) return { "@type": "Offer", ...common };
  if (verified.max !== null && verified.max > verified.min) {
    return { "@type": "AggregateOffer", ...common, lowPrice: verified.min, highPrice: verified.max, priceCurrency: verified.currency };
  }
  return { "@type": "Offer", ...common, price: verified.min, priceCurrency: verified.currency };
}

/** concert: sanitized + `slug` + `band:{slug,name}`. Returns the JSON-LD object. */
export function buildMusicEvent(c, { origin, today }) {
  const status = { cancelled: "EventCancelled", postponed: "EventPostponed" }[c.status] ?? "EventScheduled";
  const event = {
    "@context": "https://schema.org",
    "@type": "MusicEvent",
    name: `${c.band.name} en ${c.city}`,
    url: `${origin}/conciertos/${encodeURIComponent(c.slug)}`,
    startDate: dateTime(c.date, c.time),
    ...(c.date_end && { endDate: c.date_end }),
    ...(c.doors && { doorTime: dateTime(c.date, c.doors) }),
    eventStatus: `${SCHEMA}${status}`,
    eventAttendanceMode: `${SCHEMA}OfflineEventAttendanceMode`,
    // The data has no street: only locality and country
    location: { "@type": "Place", name: c.venue, address: { "@type": "PostalAddress", addressLocality: c.city, addressCountry: "ES" } },
    performer: { "@type": "MusicGroup", name: c.band.name, url: `${origin}/bands/${encodeURIComponent(c.band.slug)}` },
  };
  const offers = buildOffers(c, today);
  if (offers) event.offers = offers;
  return event;
}

/** <script> with the JSON-LD; `<` is escaped so no data can close the tag. */
export function jsonLdScript(object) {
  return `<script type="application/ld+json">${JSON.stringify(object).replace(/</g, "\\u003c")}</script>`;
}
