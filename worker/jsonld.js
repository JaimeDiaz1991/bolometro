// schema.org JSON-LD MusicEvent (+ Offer) of an already sanitized concert (sanitizeConcert). Pure, nothing invented.
import { daysBetween, madridOffsetString, madridToUtcMs } from "../web/src/shared/dates.ts";
import { isHttps, normalizePrice } from "./concerts.js";

const PRICE_STALE_AFTER_DAYS = 14; // same as web/src/staleness.js and src/ticketing.py
const SCHEMA = "https://schema.org/";

const isFresh = (checkedOn, today) => daysBetween(checkedOn, today) <= PRICE_STALE_AFTER_DAYS;

const dateTime = (date, time) => (time ? `${date}T${time}:00${madridOffsetString(date, time)}` : date);

/** Madrid wall time of `onSaleAt` is still ahead (by day, or exact if `now` is given). */
function saleIsFuture(onSaleAt, today, now) {
  if (!onSaleAt) return false;
  if (now) return madridToUtcMs(onSaleAt.slice(0, 10), onSaleAt.slice(11)) > now.getTime();
  return onSaleAt.slice(0, 10) > today;
}

function buildOffers(c, today, now) {
  if (c.status === "cancelled" || c.status === "postponed") return undefined;
  // Official channels with a web page (BOLO-144); the ticket_url is one more unless it is already a channel
  const channels = (c.sale?.channels ?? []).filter((ch) => isHttps(ch.url));
  const targets = [
    ...(isHttps(c.ticket_url) && !channels.some((ch) => ch.url === c.ticket_url) ? [{ url: c.ticket_url }] : []),
    ...channels.map((ch) => ({ url: ch.url, name: ch.name })),
  ];
  if (targets.length === 0) return undefined;
  const price = normalizePrice(c.price);
  const verified = price && isFresh(price.checked_on, today) ? price : null;
  const future = saleIsFuture(c.sale?.onSaleAt, today, now);
  const availability = c.status === "sold_out" ? "SoldOut" : future ? "PreOrder" : "InStock";
  const make = ({ url, name }) => {
    const common = {
      ...(name && { name }), url, availability: `${SCHEMA}${availability}`,
      ...(future && { validFrom: dateTime(c.sale.onSaleAt.slice(0, 10), c.sale.onSaleAt.slice(11)) }),
    };
    if (c.status === "free") return { "@type": "Offer", ...common, price: 0, priceCurrency: "EUR" };
    if (!verified) return { "@type": "Offer", ...common };
    if (verified.max !== null && verified.max > verified.min) {
      return { "@type": "AggregateOffer", ...common, lowPrice: verified.min, highPrice: verified.max, priceCurrency: verified.currency };
    }
    return { "@type": "Offer", ...common, price: verified.min, priceCurrency: verified.currency };
  };
  const offers = targets.map(make);
  return offers.length === 1 && !channels.length ? offers[0] : offers;
}

/** concert: sanitized + `slug` + `band:{slug,name}`. Returns the JSON-LD object. */
export function buildMusicEvent(c, { origin, today, now }) {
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
  const offers = buildOffers(c, today, now);
  if (offers) event.offers = offers;
  return event;
}

/** <script> with the JSON-LD; `<` is escaped so no data can close the tag. */
export function jsonLdScript(object) {
  return `<script type="application/ld+json">${JSON.stringify(object).replace(/</g, "\\u003c")}</script>`;
}

const ITEM_LIST_MAX = 20;

/** BOLO-151: ItemList de la agenda de ventas. `items`: `{ concert, opensAt }` (hito en hora de Madrid). */
export function buildItemList(items, { origin, today, now }) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: items.slice(0, ITEM_LIST_MAX).map(({ concert, opensAt }, i) => {
      const event = buildMusicEvent(concert, { origin, today, now });
      if (opensAt && event.offers) {
        const validFrom = dateTime(opensAt.slice(0, 10), opensAt.slice(11));
        event.offers = [event.offers].flat().map((o) => ({ ...o, validFrom }));
      }
      return { "@type": "ListItem", position: i + 1, item: event };
    }),
  };
}
