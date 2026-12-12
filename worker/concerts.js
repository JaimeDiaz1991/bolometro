// Pure logic of the concerts API (no dependency on the Workers runtime).
import { isPlainDate } from "../web/src/shared/dates.ts";
import { isSafeHttpsUrl } from "../web/src/shared/safe-url.js";

/** true if `url` is a safe absolute https URL (no credentials, BOLO-98). */
export function isHttps(url) {
  return isSafeHttpsUrl(url);
}

/**
 * Date and sources for a multi-band response: the OLDEST date (a guarantee that everything
 * shown was checked at least then) and the union of https sources, deduped and sorted.
 */
export function aggregateMeta(bands) {
  const dates = bands.map((b) => b.updated_on).filter(isIsoDate).sort();
  const sources = [...new Set(bands.flatMap((b) => b.sources ?? []).filter(isHttps))].sort();
  return { updated_on: dates[0] ?? null, sources };
}

/** Closed list of concert statuses (same as STATUSES in src/concerts.py). */
export const STATUSES = ["confirmed", "sold_out", "cancelled", "postponed", "venue_changed", "free"];

/** What a history entry can record (same as HISTORY_CHANGES in src/concerts.py). */
export const HISTORY_CHANGES = ["status", "date", "venue", "time", "ticket_url", "on_sale", "presale", "channel"];
export const HISTORY_MAX = 10;

/** The status if it is one of STATUSES, otherwise null (no garbage is propagated). */
export function normalizeStatus(value) {
  return STATUSES.includes(value) ? value : null;
}

/** Closed list of currencies (same as CURRENCIES in src/concerts.py). */
export const CURRENCIES = ["EUR"];

const isAmount = (n) => typeof n === "number" && Number.isFinite(n) && n >= 0;
const isIsoDate = (d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && isPlainDate(d);

/** A clean copy of the price, or null if it is missing or invalid (same rules as the Python validator). */
export function normalizePrice(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  const { min, max = null, currency = "EUR", fees_included = null, door_min = null, fees = null, source, checked_on } = value;
  if (!isAmount(min) || (max !== null && (!isAmount(max) || max < min))) return null;
  if (door_min !== null && !isAmount(door_min)) return null;
  if (fees !== null && !isAmount(fees)) return null;
  if (!CURRENCIES.includes(currency)) return null;
  if (fees_included !== null && typeof fees_included !== "boolean") return null;
  if (!isHttps(source) || !isIsoDate(checked_on)) return null;
  return { min, max, currency, fees_included, door_min, fees, source, checked_on };
}

/** Closed list of ticket link check states (same as TICKET_CHECK_STATES in src/concerts.py). */
export const TICKET_CHECK_STATES = ["ok", "broken", "mismatch"];

/** Availability read from the ticket page (same as TICKET_CHECK_AVAILABILITIES in src/concerts.py, BOLO-145). */
export const TICKET_CHECK_AVAILABILITIES = ["on_sale", "limited", "not_on_sale_yet", "sold_out"];

/** A clean copy of the ticket check, or null if it is missing or invalid. */
export function normalizeTicketCheck(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  const { state, checked_on, source } = value;
  // An invalid availability becomes null; it does not discard the check
  const availability = TICKET_CHECK_AVAILABILITIES.includes(value.availability) ? value.availability : null;
  if (!TICKET_CHECK_STATES.includes(state) || !isIsoDate(checked_on) || !isHttps(source)) return null;
  return { state, availability, checked_on, source };
}

/** Today's date (YYYY-MM-DD) in Europe/Madrid: the Worker runs in UTC and the concerts are in Spain. */
export function todayInMadrid(now = new Date()) {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Concerts dated today or later, sorted by (date, time; no time last in the day; city). */
export function upcoming(list, today) {
  // ISO dates and HH:MM times compare correctly as text
  const compare = (a, b) =>
    a < b ? -1 : a > b ? 1 : 0;
  return list
    .filter((c) => (c.date_end ?? c.date) >= today) // an event in progress is still upcoming
    .sort((a, b) =>
      compare(a.date, b.date) ||
      (a.time == null) - (b.time == null) ||
      compare(a.time ?? "", b.time ?? "") ||
      // Cities are Spanish, so they sort with Spanish rules (accented "A" before "B")
      String(a.city).localeCompare(String(b.city), "es"));
}

/** Optional free text: trimmed, 1-200 code points, no HTML; otherwise null. */
export function normalizeNotes(value) {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text !== "" && [...text].length <= 200 && !/[<>]/.test(text) ? text : null;
}

/** Optional area (province / metropolitan area): 1-100 chars of plain text, no HTML or parentheses; otherwise null. */
export function normalizeArea(value) {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text !== "" && [...text].length <= 100 && !/[<>()[\]]/.test(text) ? text : null;
}

/** Range of a multi-day event: `date_end` only if it is a valid date after `date`; `date_confirmed` false only with a range. */
export function normalizeDateRange(c) {
  const end = isValidDate(c.date_end) && isValidDate(c.date) && c.date_end > c.date ? c.date_end : null;
  return { date_end: end, date_confirmed: end === null || c.date_confirmed !== false };
}

export const TICKET_NOTES = ["not_on_sale_yet", "no_official_seller", "free", "door_only"];

/** Why a concert has no tickets link: one of TICKET_NOTES, else null. */
export function normalizeTicketNote(value) {
  return TICKET_NOTES.includes(value) ? value : null;
}

const isPlain = (v, max) => typeof v === "string" && v.trim() !== "" && [...v].length <= max && !/[<>]/.test(v);

/** Old venue: only with status venue_changed, plain text 1-100 without parentheses/HTML and different from the venue. */
export function normalizePreviousVenue(value, status, venue) {
  if (status !== "venue_changed" || typeof value !== "string") return null;
  const text = value.trim();
  return text !== "" && [...text].length <= 100 && !/[<>()[\]]/.test(text) && text !== venue ? text : null;
}

/** Valid history entries (most recent first as stored), max HISTORY_MAX; always an array. */
export function normalizeHistory(value) {
  if (!Array.isArray(value)) return [];
  const text = (v) => (v === null || v === undefined ? null : isPlain(v, 100) ? v : false);
  const out = [];
  for (const h of value) {
    if (h === null || typeof h !== "object" || !isValidDate(h.on) || !HISTORY_CHANGES.includes(h.change)) continue;
    const from = text(h.from);
    const to = text(h.to);
    if (from === false || to === false) continue;
    out.push({ on: h.on, change: h.change, from, to });
    if (out.length === HISTORY_MAX) break;
  }
  return out;
}

// --- Sale data (BOLO-144). Same rules as _optional_sale in src/concerts.py ---

export const PRESALE_KINDS = ["artist", "fan_club", "promoter", "venue", "bank", "ticketer", "other"];
export const CHANNEL_KINDS = ["ticketer", "venue_web", "box_office", "promoter", "other"];
const SALE_LIST_MAX = 6;

const TRACKING_PARAM = /^(utm_.*|affid|aff_id|affiliate|affiliate_id|aff_sub|clickref|awc|irclickid|gclid|fbclid)$/i;
const AFFILIATE_HOSTS = ["awin1.com", "evyy.net", "impact.com", "tradedoubler.com"];
const DATETIME = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/;

/** https URL without affiliate wrapper or tracking parameters. */
function isCleanUrl(url) {
  if (!isHttps(url)) return false;
  const u = new URL(url);
  const host = u.hostname.toLowerCase();
  if (AFFILIATE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) return false;
  return [...u.searchParams.keys()].every((k) => !TRACKING_PARAM.test(k));
}

const isDateTime = (v) => typeof v === "string" && DATETIME.test(v) && isValidDate(v.slice(0, 10));
const isLimit = (v) => v === null || (Number.isInteger(v) && v >= 1 && v <= 20);
const isNullableBool = (v) => v === null || typeof v === "boolean";
const orNull = (v) => (v === undefined ? null : v);

function normalizePresale(p, concertStart) {
  if (p === null || typeof p !== "object" || !PRESALE_KINDS.includes(p.kind)) return null;
  const regUrl = orNull(p.registration_url);
  const regEnds = orNull(p.registration_ends_at);
  const endsAt = orNull(p.ends_at);
  const codeRequired = orNull(p.code_required);
  const limit = orNull(p.limit_per_person);
  if (!isPlain(p.name, 100) || !isCleanUrl(p.url) || !isDateTime(p.starts_at) || p.starts_at >= concertStart) return null;
  if (endsAt !== null && (!isDateTime(endsAt) || endsAt <= p.starts_at)) return null;
  if ((regUrl === null) !== (regEnds === null)) return null;
  if (regUrl !== null && (!isCleanUrl(regUrl) || !isDateTime(regEnds) || regEnds >= p.starts_at)) return null;
  if (!isNullableBool(codeRequired) || !isLimit(limit)) return null;
  return {
    name: p.name.trim(), kind: p.kind, registrationUrl: regUrl, registrationEndsAt: regEnds,
    startsAt: p.starts_at, endsAt, codeRequired, limitPerPerson: limit, url: p.url,
  };
}

function normalizeChannel(ch) {
  if (ch === null || typeof ch !== "object" || !CHANNEL_KINDS.includes(ch.kind) || !("url" in ch)) return null;
  const note = orNull(ch.note);
  if (!isPlain(ch.name, 100) || (ch.url !== null && !isCleanUrl(ch.url)) || (note !== null && !isPlain(note, 100))) return null;
  return { kind: ch.kind, name: ch.name.trim(), url: ch.url, note: note === null ? null : note.trim() };
}

/**
 * Clean camelCase copy of a concert's `sale`, or null if there is none, it is invalid or incoherent
 * with the concert (dates), or the concert is cancelled/postponed (the sale is ignored then).
 */
export function normalizeSale(value, concert) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  if (concert.status === "cancelled" || concert.status === "postponed") return null;
  const concertStart = `${concert.date}T${concert.time ?? "23:59"}`;
  const onSaleAt = orNull(value.on_sale_at);
  const limit = orNull(value.limit_per_person);
  const mayVary = orNull(value.price_may_vary);
  const rawPresales = orNull(value.presales) ?? [];
  const rawChannels = orNull(value.channels) ?? [];
  const rawResale = orNull(value.resale);
  if (onSaleAt !== null && (!isDateTime(onSaleAt) || onSaleAt >= concertStart)) return null;
  if (!isLimit(limit) || !isNullableBool(mayVary)) return null;
  if (!isHttps(value.source) || !isIsoDate(value.checked_on)) return null;
  if (!Array.isArray(rawPresales) || !Array.isArray(rawChannels) || rawPresales.length > SALE_LIST_MAX || rawChannels.length > SALE_LIST_MAX) return null;
  const presales = rawPresales.map((p) => normalizePresale(p, concertStart));
  const channels = rawChannels.map(normalizeChannel);
  if (presales.includes(null) || channels.includes(null)) return null;
  let resale = null;
  if (rawResale !== null) {
    if (typeof rawResale !== "object" || !isPlain(rawResale.name, 100) || !isCleanUrl(rawResale.url)) return null;
    resale = { name: rawResale.name.trim(), url: rawResale.url };
  }
  return { onSaleAt, limitPerPerson: limit, priceMayVary: mayVary, presales, channels, resale, source: value.source, checkedOn: value.checked_on };
}

/** A concert as exposed by the API: non-https URLs and invalid status/price are nulled. */
export function sanitizeConcert(c) {
  const ticketCheck = normalizeTicketCheck(c.ticket_check);
  // A broken or mismatching link is never exposed
  const linkIsBad = ticketCheck !== null && ticketCheck.state !== "ok";
  const out = {
    slug: typeof c.slug === "string" ? c.slug : null,
    date: c.date,
    ...normalizeDateRange(c),
    time: c.time ?? null,
    doors: c.doors ?? null,
    city: c.city,
    area: normalizeArea(c.area),
    venue: c.venue,
    lat: Number.isFinite(c.lat) ? c.lat : null,
    lon: Number.isFinite(c.lon) ? c.lon : null,
    ticket_url: isHttps(c.ticket_url) && !linkIsBad ? c.ticket_url : null,
    source: isHttps(c.source) ? c.source : null,
    checked_on: c.checked_on ?? null,
    status: normalizeStatus(c.status),
    previous_venue: normalizePreviousVenue(c.previous_venue, normalizeStatus(c.status), c.venue),
    history: normalizeHistory(c.history),
    price: normalizePrice(c.price),
    ticket_check: ticketCheck,
    notes: normalizeNotes(c.notes),
    festival: typeof c.festival === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(c.festival) ? c.festival : null,
    ticket_note: isHttps(c.ticket_url) ? null : normalizeTicketNote(c.ticket_note),
    sale: normalizeSale(c.sale, c),
    announcedOn: isValidDate(c.announced_on) ? c.announced_on : null,
  };
  if (c.band) out.band = { slug: c.band.slug, name: c.band.name };
  return out;
}

/** Lowercase text without accents, for comparing cities. */
export function normalizeText(value) {
  return String(value ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

/** true if `value` is a real YYYY-MM-DD date. */
export const isValidDate = (d) =>
  isIsoDate(d) && isPlainDate(d);

/**
 * Filters by city (ignoring case and accents) and by inclusive date range `to`. The city matches the effective
 * area (`area ?? city`); if no concert has that area, it falls back to the exact municipality. Empty filters do nothing.
 */
export function filterConcerts(list, { city, to } = {}) {
  const wanted = city ? normalizeText(city) : null;
  const areaOf = (c) => normalizeText(normalizeArea(c.area) ?? c.city);
  const byArea = wanted && list.some((c) => areaOf(c) === wanted);
  const matches = (c) => !wanted || (byArea ? areaOf(c) === wanted : normalizeText(c.city) === wanted);
  return list.filter((c) => matches(c) && (!to || c.date <= to));
}

/** Body of GET /api/concerts: upcoming concerts with non-https URLs sanitized. */
export function concertsResponse(data, today) {
  return {
    artist: data.name,
    updated_on: data.updated_on,
    today,
    sources: (data.sources ?? []).filter(isHttps),
    concerts: upcoming(data.concerts ?? [], today).map(sanitizeConcert),
  };
}

/** Maximum number of unique ids accepted in one request. */
export const MAX_IDS = 100;

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * Parses a comma separated list of slugs. Absent (null) => {ids: null}; empty => {ids: []}.
 * Trims, lowercases and dedupes keeping order; a trailing comma is tolerated.
 * Invalid format or more than MAX_IDS => {error}.
 */
export function parseIds(raw) {
  if (raw === null || raw === undefined) return { ids: null };
  const parts = raw.split(",").map((s) => s.trim().toLowerCase());
  if (parts.at(-1) === "") parts.pop();
  if (parts.length === 1 && parts[0] === "") return { ids: [] };
  if (parts.some((s) => s.length > 64 || !SLUG.test(s))) return { error: "Invalid id list" };
  const ids = [...new Set(parts)];
  if (ids.length > MAX_IDS) return { error: `Too many ids (max ${MAX_IDS})` };
  return { ids };
}
