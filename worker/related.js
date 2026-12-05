// Related bands: pure logic (no I/O, knows no band).
// Score: +3 same primary style; +2 for each direction where one's primary is among the other's
// secondary styles; +1 per shared secondary; +1 if both play the same city with future concerts
// at most 90 days apart. Only bands with score >= MIN_SCORE are related (a single shared secondary
// style or just the same city is not affinity enough; BOLO-64). Literal style slugs only (no parent/child hierarchy).
import { daysBetween as plainDaysBetween } from "../web/src/shared/dates.ts";
import { normalizeText } from "./concerts.js";

export const MIN_SCORE = 2;
const daysBetween = (a, b) => Math.abs(plainDaysBetween(a, b));
const secondary = (b) => [...new Set(b.styles?.secondary ?? [])];

// First city (as `base` writes it) where both play within the window, or null
function sharedCity(base, other, today, windowDays) {
  const future = (b) => (b.concerts ?? []).filter((c) => (c.date_end ?? c.date) >= today);
  const theirs = future(other);
  for (const c of future(base)) {
    const key = normalizeText(c.city);
    if (theirs.some((o) => normalizeText(o.city) === key && daysBetween(c.date, o.date) <= windowDays)) return c.city;
  }
  return null;
}

/** { score, matches, reasons } of `other` relative to `base`. `matches` = style coincidences (no city). */
export function scoreRelated(base, other, { today, windowDays = 90 }) {
  const reasons = [];
  let score = 0;
  const bp = base.styles?.primary;
  const op = other.styles?.primary;
  const bs = secondary(base);
  const os = secondary(other);

  const samePrimary = Boolean(bp) && bp === op;
  if (samePrimary) {
    score += 3;
    reasons.push("same_primary");
  }
  const cross = [bp && os.includes(bp), op && bs.includes(op)].filter(Boolean).length;
  if (cross) {
    score += 2 * cross;
    reasons.push("primary_in_secondary");
  }
  const shared = bs.filter((s) => os.includes(s));
  score += shared.length;
  reasons.push(...shared.map((s) => `shared_secondary:${s}`));

  const matches = (samePrimary ? 1 : 0) + cross + shared.length;
  const city = sharedCity(base, other, today, windowDays);
  if (city !== null) {
    score += 1;
    reasons.push(`same_city:${city}`);
  }
  return { score, matches, reasons };
}

/** Top `limit` of `others` (excluding itself, score >= minScore) in a deterministic total order. */
export function rankRelated(base, others, { today, limit = 5, windowDays = 90, minScore = MIN_SCORE }) {
  return others
    .filter((o) => o.slug !== base.slug)
    .map((band) => ({ band, ...scoreRelated(base, band, { today, windowDays }) }))
    .filter((r) => r.score >= minScore)
    .sort((x, y) =>
      y.score - x.score ||
      y.matches - x.matches ||
      x.band.name.localeCompare(y.band.name, "es") ||
      (x.band.slug < y.band.slug ? -1 : x.band.slug > y.band.slug ? 1 : 0))
    .slice(0, limit)
    .map(({ band, score, reasons }) => ({ band, score, reasons }));
}
