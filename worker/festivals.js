// Festivals (BOLO-80): same rules as src/festivals.py, kept aligned by the same test cases.
import { isHttps } from "./concerts.js";

export const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
// Roundtrip: rejects non-existent dates such as 2026-02-31
const validDate = (d) => {
  if (typeof d !== "string" || !ISO_DATE.test(d)) return false;
  const t = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
};
const text = (v) => typeof v === "string" && v.trim().length > 0;

/** List of problems of a raw festival record (empty = valid). */
export function validateFestival(f) {
  const errors = [];
  if (!f || typeof f !== "object") return ["not an object"];
  if (typeof f.slug !== "string" || !SLUG.test(f.slug)) errors.push("slug");
  for (const k of ["name", "city", "venue"]) if (!text(f[k])) errors.push(k);
  for (const k of ["start_date", "end_date", "checked_on"]) if (!validDate(f[k])) errors.push(k);
  if (validDate(f.start_date) && validDate(f.end_date) && f.start_date > f.end_date) errors.push("date range");
  if (!isHttps(f.website)) errors.push("website");
  if (!Array.isArray(f.sources) || f.sources.length === 0 || !f.sources.every(isHttps)) errors.push("sources");
  if (f.pass != null) {
    if (typeof f.pass !== "object" || !isHttps(f.pass.url)) errors.push("pass.url");
    const p = f.pass.price;
    if (p != null && !(typeof p === "object" && typeof p.amount === "number" && Number.isFinite(p.amount) && p.amount >= 0 && p.currency === "EUR")) errors.push("pass.price");
  }
  if (f.day_tickets_url != null && !isHttps(f.day_tickets_url)) errors.push("day_tickets_url");
  return errors;
}

function normalizePass(pass) {
  if (!pass || !isHttps(pass.url)) return null;
  const p = pass.price;
  const price = p && Number.isFinite(p.amount) && p.amount >= 0 && p.currency === "EUR" ? { amount: p.amount, currency: p.currency } : null;
  return { url: pass.url, price };
}

/** A festival as exposed by the API: only known fields, non-https URLs nulled. */
export function sanitizeFestival(f) {
  return {
    slug: f.slug,
    name: f.name,
    city: f.city,
    venue: f.venue,
    start_date: f.start_date,
    end_date: f.end_date,
    website: isHttps(f.website) ? f.website : null,
    pass: normalizePass(f.pass),
    day_tickets_url: isHttps(f.day_tickets_url) ? f.day_tickets_url : null,
    checked_on: f.checked_on ?? null,
    sources: (f.sources ?? []).filter(isHttps),
  };
}

/** Problems of the festival references of the concerts (unknown slug or date outside the range). */
export function checkFestivalRefs(bands, festivals) {
  const bySlug = new Map(festivals.map((f) => [f.slug, f]));
  const errors = [];
  for (const b of bands) {
    for (const c of b.concerts ?? []) {
      if (c.festival == null) continue;
      const f = bySlug.get(c.festival);
      if (!f) errors.push(`${b.slug}: unknown festival "${c.festival}" (${c.date})`);
      else if (c.date < f.start_date || c.date > f.end_date) errors.push(`${b.slug}: concert of ${c.date} is outside the range of festival "${c.festival}"`);
    }
  }
  return errors;
}
