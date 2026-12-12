// Rumors (BOLO-188): same format as src/rumors.py. The official-domain rule lives only in Python (needs band data).
import { isHttps } from "./concerts.js";
import { SLUG } from "./festivals.js";
import { addDays, isPlainDate } from "../web/src/shared/dates.ts";

const KINDS = ["tour", "album", "concert", "collab", "festival"];
const RELIABILITIES = ["official_hint", "media", "rumor"];
export const DEFAULT_TTL_DAYS = 60;

const plain = (v, max = 200) => typeof v === "string" && v.trim().length > 0 && v.trim().length <= max && !/[<>]/.test(v);
const day = (d) => typeof d === "string" && isPlainDate(d);
const i18n = (o) => o && typeof o === "object" && plain(o.es) && plain(o.en);
const tracked = (url) => /[?&](utm_[^=&]*|affid|aff_id|affiliate|affiliate_id|aff_sub|clickref|awc|irclickid|gclid|fbclid)(=|&|$)/i.test(url);

export const expiresOn = (r) => r.expires_on ?? addDays(r.first_seen, DEFAULT_TTL_DAYS);

/** Problems of a raw rumor record (empty = valid). */
export function validateRumor(r) {
  const errors = [];
  if (!r || typeof r !== "object") return ["not an object"];
  if (typeof r.id !== "string" || !SLUG.test(r.id)) errors.push("id");
  if (!KINDS.includes(r.kind)) errors.push("kind");
  if (!RELIABILITIES.includes(r.reliability)) errors.push("reliability");
  if (!["rumor", "confirmed", "denied"].includes(r.status)) errors.push("status");
  if (!plain(r.band, 100)) errors.push("band");
  if (!i18n(r.title)) errors.push("title");
  if (!i18n(r.summary)) errors.push("summary");
  const ok = Array.isArray(r.sources) && r.sources.length > 0 && r.sources.every((s) => s && isHttps(s.url) && !tracked(s.url) && plain(s.outlet, 100) && day(s.published_on));
  if (!ok) errors.push("sources");
  for (const k of ["first_seen", "checked_on"]) if (!day(r[k])) errors.push(k);
  if (r.expires_on != null && !day(r.expires_on)) errors.push("expires_on");
  if (r.status === "confirmed" ? typeof r.confirmed_concert !== "string" || !SLUG.test(r.confirmed_concert) : r.confirmed_concert != null) errors.push("confirmed_concert");
  if (r.cities != null && !(Array.isArray(r.cities) && r.cities.every((c) => plain(c, 100)))) errors.push("cities");
  return errors;
}

/** Status shown to users: an open rumor past its expiry is `expired` (computed). */
export const effectiveStatus = (r, today) => (r.status === "rumor" && today > expiresOn(r) ? "expired" : r.status);

/** A rumor as exposed by the API: only known fields, non-https sources dropped. */
export function sanitizeRumor(r, today) {
  return {
    id: r.id,
    kind: r.kind,
    band: r.band,
    title: r.title,
    summary: r.summary,
    reliability: r.reliability,
    status: effectiveStatus(r, today),
    sources: (r.sources ?? []).filter((s) => isHttps(s.url)).map((s) => ({ url: s.url, outlet: s.outlet, published_on: s.published_on })),
    first_seen: r.first_seen,
    checked_on: r.checked_on,
    expires_on: expiresOn(r),
    confirmed_concert: r.confirmed_concert ?? null,
    cities: r.cities ?? [],
  };
}

/** Active rumors (status `rumor`, not expired) unless `all`. Newest first. */
export function listRumors(rumors, today, all = false) {
  return rumors
    .map((r) => sanitizeRumor(r, today))
    .filter((r) => all || r.status === "rumor")
    .sort((a, b) => b.first_seen.localeCompare(a.first_seen) || a.id.localeCompare(b.id));
}
