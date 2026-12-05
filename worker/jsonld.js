// schema.org JSON-LD MusicEvent (+ Offer) of an already sanitized concert (sanitizeConcert). Pure, nothing invented.
import { daysBetween, madridOffsetString } from "../web/src/shared/dates.ts";
import { isHttps, normalizePrice } from "./concerts.js";

const PRICE_STALE_AFTER_DAYS = 14; // same as web/src/staleness.js and src/ticketing.py
const SCHEMA = "https://schema.org/";

const isFresh = (checkedOn, today) => daysBetween(checkedOn, today) <= PRICE_STALE_AFTER_DAYS;

const dateTime = (date, time) => (time ? `${date}T${time}:00${madridOffsetString(date, time)}` : date);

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
