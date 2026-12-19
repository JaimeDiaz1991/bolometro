// Subscribable iCalendar feed (BOLO-77). Pure and deterministic: same input = same text (the ETag does not change by itself).
// Local Europe/Madrid times with a fixed VTIMEZONE (EU rules); no time => all-day event.
import { epochDay } from "../web/src/shared/dates.ts";
import { SITE_ORIGIN } from "../web/src/site.js";
import { reminderEventLines } from "../web/src/ics.js";
import es from "../web/src/locales/es.json";
import { reminderMilestones } from "../web/src/reminders.js";

const TZ = "Europe/Madrid";
const PRODID = "-//Bolometro//Feed//EN";
const DURATION_HOURS = 2;
/** Past concerts are kept this long so cancellations reach the client. */
export const KEEP_PAST_DAYS = 30;
const DAY = 86_400_000;

const VTIMEZONE = [
  "BEGIN:VTIMEZONE", `TZID:${TZ}`,
  "BEGIN:STANDARD", "DTSTART:19701025T030000", "TZOFFSETFROM:+0200", "TZOFFSETTO:+0100", "TZNAME:CET", "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU", "END:STANDARD",
  "BEGIN:DAYLIGHT", "DTSTART:19700329T020000", "TZOFFSETFROM:+0100", "TZOFFSETTO:+0200", "TZNAME:CEST", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU", "END:DAYLIGHT",
  "END:VTIMEZONE",
];

const pad = (n) => String(n).padStart(2, "0");
const dayStamp = (d) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
const localStamp = (d) => `${dayStamp(d)}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00`;
// Wall time as a UTC-based Date, only for arithmetic (built from numbers, never from a string)
const parse = (date, time = "00:00") => {
  const [h, m] = time.split(":").map(Number);
  return new Date(epochDay(date) * DAY + (h * 60 + m) * 60_000);
};

const escapeText = (text) => String(text ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n|\r|\n/g, "\\n");

/** Folds to 75 UTF-8 octets without splitting characters. */
function fold(line) {
  const encoder = new TextEncoder();
  const lines = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > 75) {
      lines.push(current);
      current = " ";
      size = 1;
    }
    current += char;
    size += bytes;
  }
  lines.push(current);
  return lines.join("\r\n");
}

function status(c) {
  if (c.status === "cancelled") return "CANCELLED";
  if (c.status === "postponed" || c.date_confirmed === false) return "TENTATIVE";
  return "CONFIRMED";
}

function timing(c) {
  if (c.date_end) {
    return { allDay: true, start: dayStamp(parse(c.date)), end: dayStamp(new Date(parse(c.date_end).getTime() + DAY)) };
  }
  if (c.time) {
    const start = parse(c.date, c.time);
    return { allDay: false, start: localStamp(start), end: localStamp(new Date(start.getTime() + DURATION_HOURS * 3_600_000)) };
  }
  return { allDay: true, start: dayStamp(parse(c.date)), end: dayStamp(new Date(parse(c.date).getTime() + DAY)) };
}

function vevent({ band, concert: c, slug }, origin) {
  const when = timing(c);
  const stamp = /^\d{4}-\d{2}-\d{2}$/.test(c.checked_on ?? "") ? `${c.checked_on.replaceAll("-", "")}T000000Z` : "19700101T000000Z";
  const description = [];
  if (c.status === "venue_changed" && c.previous_venue) description.push(`Sala anterior / Previous venue: ${c.previous_venue}`);
  if (c.doors) description.push(`Puertas / Doors: ${c.doors}`);
  if (c.ticket_url) description.push(c.ticket_url);
  const lines = [
    "BEGIN:VEVENT",
    `UID:${slug}@bolometro`,
    `DTSTAMP:${stamp}`,
    `SEQUENCE:${c.history?.length ?? 0}`,
    when.allDay ? `DTSTART;VALUE=DATE:${when.start}` : `DTSTART;TZID=${TZ}:${when.start}`,
    when.allDay ? `DTEND;VALUE=DATE:${when.end}` : `DTEND;TZID=${TZ}:${when.end}`,
    `SUMMARY:${escapeText([band.name, c.city].filter(Boolean).join(" - "))}`,
    `LOCATION:${escapeText([c.venue, c.city].filter(Boolean).join(", "))}`,
    `STATUS:${status(c)}`,
    `URL:${origin}/conciertos/${slug}`,
  ];
  if (description.length) lines.push(`DESCRIPTION:${escapeText(description.join("\n"))}`);
  lines.push("END:VEVENT");
  return lines;
}

const stampOf = (c) => (/^\d{4}-\d{2}-\d{2}$/.test(c.checked_on ?? "") ? `${c.checked_on.replaceAll("-", "")}T000000Z` : "19700101T000000Z");
const ES = es;
const t = (key, params) => ES[key].replace(/\{\{(\w+)\}\}/g, (_, k) => params[k] ?? "");
const limitText = (n) => t("remindLimit", { count: n });

/** Official https channels of the sale ("Name: url"); never resale or affiliate links (the data is already cleaned, this is a second filter). */
function officialChannels(c) {
  const list = Array.isArray(c.sale?.channels) ? c.sale.channels : [];
  return list.flatMap((ch) => {
    if (typeof ch?.url !== "string" || !ch.url.startsWith("https://") || /[?&](utm_|aff|ref=)/i.test(ch.url)) return [];
    return [`${ch.name ? `${ch.name}: ` : ""}${ch.url}`];
  });
}

/** Sale phases (registration, presale, general sale) still in the future, and "tickets back" if history says so. A cancelled concert keeps them as CANCELLED. */
function reminderEvents({ band, concert: c, slug }, now, origin) {
  const city = c.city ?? "";
  const cancelled = c.status === "cancelled" || c.status === "postponed";
  // saleState ignores the sale of a cancelled concert: it is read as if it were not, to be able to cancel the events already published
  const source = cancelled ? { ...c, status: undefined } : c;
  const channels = cancelled ? [] : officialChannels(c);
  const lines = reminderMilestones(source, now, { artist: band.name, city, t }).flatMap((m) =>
    reminderEventLines({ ...m, channels, cancelled, sequence: c.history?.length ?? 0, url: m.url ?? `${origin}/conciertos/${slug}` },
      { uid: `${slug}-${m.id}@bolometro`, stamp: stampOf(c), limitText }));
  // "Tickets back" has no field of its own: only the history entry sold_out -> on_sale (30 days)
  for (const h of c.history ?? []) {
    if (h.change !== "status" || h.from !== "sold_out" || (h.to !== "on_sale" && h.to !== null)) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(h.on ?? "") || epochDay(h.on) < epochDay(now.toISOString().slice(0, 10)) - KEEP_PAST_DAYS) continue;
    const day = parse(h.on);
    lines.push(
      "BEGIN:VEVENT", `UID:${slug}-reabierta-${h.on}@bolometro`, `DTSTAMP:${stampOf(c)}`,
      `DTSTART;VALUE=DATE:${dayStamp(day)}`, `DTEND;VALUE=DATE:${dayStamp(new Date(day.getTime() + DAY))}`,
      `SUMMARY:${escapeText(t("remindTitleBackOnSale", { artist: band.name, city }))}`, `URL:${origin}/conciertos/${slug}`, "END:VEVENT");
  }
  return lines;
}

/**
 * `concerts`: [{ band:{slug,name}, slug, concert }] (slug is the concert page slug, stable UID).
 * Includes future concerts and those of the last KEEP_PAST_DAYS days.
 */
export function buildFeed({ name, concerts, now = new Date(), origin = SITE_ORIGIN }) {
  return wrap(name, keep(concerts, now).flatMap((e) => [...vevent(e, origin), ...reminderEvents(e, now, origin)]));
}

/** Only the sale phases (BOLO-186): a feed with no sale data is valid and empty. */
export function buildSalesFeed({ name, concerts, now = new Date(), origin = SITE_ORIGIN }) {
  return wrap(name, keep(concerts, now).flatMap((e) => reminderEvents(e, now, origin)));
}

function keep(concerts, now) {
  const limit = new Date(now.getTime() - KEEP_PAST_DAYS * DAY).toISOString().slice(0, 10);
  return concerts
    .filter((e) => (e.concert.date_end ?? e.concert.date) >= limit)
    .sort((a, b) => a.concert.date.localeCompare(b.concert.date) || a.slug.localeCompare(b.slug));
}

function wrap(name, events) {
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", `PRODID:${PRODID}`, "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(name)}`, `X-WR-TIMEZONE:${TZ}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT12H", "X-PUBLISHED-TTL:PT12H",
    ...VTIMEZONE,
    ...events,
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}
