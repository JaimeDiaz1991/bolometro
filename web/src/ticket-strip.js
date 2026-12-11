// BOLO-150: ticket strip (pure rules, no DOM). Computed on the client with the real clock.
import { saleState } from "./shared/sale-state.ts";
import { isPlainDate, isPlainTime, madridToUtcMs } from "./shared/dates.ts";
import { canFeature } from "./featured.js";

export const GROUP_LIMIT = 8;
export const URGENT_HOURS = 72;
export const SOON_DAYS = 14;
export const GROUP_IDS = ["urgent", "soon", "last", "new"];
export const STRIP_HREF = "/entradas";

const HOUR_MS = 3_600_000;

/** Instant of a Madrid wall time "YYYY-MM-DDTHH:MM"; null if invalid. */
function instant(value) {
  const [date = "", time = ""] = String(value ?? "").split("T");
  return isPlainDate(date) && isPlainTime(time) ? madridToUtcMs(date, time) : null;
}

/** Deadline (ms) of the relevant action; Infinity if open-ended. */
export function deadlineMs(state) {
  if (state.kind === "registration_open") return instant(state.registrationEndsAt);
  if (state.kind === "presale_open") return state.closesAt ? instant(state.closesAt) : Infinity;
  if (state.kind === "on_sale_soon") return instant(state.opensAt);
  return null;
}

/** `{ concert, state, group, deadline }`, or null if the concert is not in the strip. One bucket only, by priority. */
export function classify(concert, now, siblings = []) {
  const state = saleState(concert, now, siblings);
  const left = deadlineMs(state);
  const ahead = left === null ? null : left - now.getTime();
  let group = null;
  if (state.kind === "presale_open") group = "urgent";
  else if (state.kind === "registration_open" && ahead !== null && ahead > 0 && ahead <= URGENT_HOURS * HOUR_MS) group = "urgent";
  else if (state.kind === "on_sale_soon" && ahead !== null && ahead > 0) {
    if (ahead <= URGENT_HOURS * HOUR_MS) group = "urgent";
    else if (ahead <= SOON_DAYS * 24 * HOUR_MS) group = "soon";
  }
  if (!group && (state.kind === "limited" || state.kind === "back_on_sale")) group = "last";
  if (!group && state.isNew && !["cancelled", "postponed", "sold_out", "unknown"].includes(state.kind)) group = "new";
  return group ? { concert, state, group, deadline: left } : null;
}

/** Non-empty buckets in fixed order: favorites first, then deadline (urgent/soon) or date (last/new). */
export function buildStrip(concerts, { now = new Date(), favorites = new Set() } = {}) {
  const items = concerts.flatMap((c) => {
    // Extra dates are compared only with the same band's concerts
    const siblings = concerts.filter((o) => o.bandSlug === c.bandSlug);
    const item = classify(c, now, siblings);
    return item ? [item] : [];
  });
  const byDate = (a, b) =>
    String(a.concert.date).localeCompare(String(b.concert.date)) || String(a.concert.slug).localeCompare(String(b.concert.slug));
  const fav = (i) => (favorites.has(i.concert.bandSlug) ? 0 : 1);
  return GROUP_IDS.map((id) => {
    const key = id === "urgent" || id === "soon";
    const sorted = items
      .filter((i) => i.group === id)
      .sort((a, b) => fav(a) - fav(b) || (key && a.deadline !== b.deadline ? (a.deadline < b.deadline ? -1 : 1) : 0) || byDate(a, b));
    return { id, items: sorted.slice(0, GROUP_LIMIT) };
  }).filter((g) => g.items.length > 0);
}

/** Same rule as the featured block: no filters, search, day or map city. */
export const canShowStrip = canFeature;

const WEEK_MS = 7 * 24 * HOUR_MS;

/** BOLO-152: how many sales matter this week: open presales/registrations plus sales opening in 7 days or less. */
export function salesThisWeek(concerts, now = new Date()) {
  let n = 0;
  for (const c of concerts) {
    const state = saleState(c, now, []);
    if (state.kind === "presale_open" || state.kind === "registration_open") n++;
    else if (state.kind === "on_sale_soon") {
      const ahead = (instant(state.opensAt) ?? Infinity) - now.getTime();
      if (ahead > 0 && ahead <= WEEK_MS) n++;
    }
  }
  return n;
}
