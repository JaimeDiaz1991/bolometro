import { todayInMadrid } from "./concerts.js";

// Browser 1 min, edge 10 min (the body changes at Madrid midnight), serve stale for a day while revalidating.
// It lives outside index.js: local workerd (wrangler dev) rejects non-function exports in the Worker entry module.
export const CACHE_CONTROL = "public, max-age=60, s-maxage=600, stale-while-revalidate=86400";
// iCalendar feeds (BOLO-77): 1 h at the edge; clients refresh every 8-24 h anyway.
export const ICAL_CACHE_CONTROL = "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400";

// /api/concerts (BOLO-15): the body changes at Madrid midnight, so the TTL never goes past it.
const HOUR = 3600 * 1000;

export function secondsToMadridMidnight(now) {
  const [year, month, day] = todayInMadrid(now).split("-").map(Number);
  const utcMidnight = Date.UTC(year, month - 1, day + 1); // of the next Madrid day
  const next = new Date(utcMidnight).toISOString().slice(0, 10);
  // Madrid is UTC+2 or UTC+1; DST changes never happen at midnight
  let midnight = utcMidnight - 2 * HOUR;
  if (todayInMadrid(new Date(midnight)) !== next) midnight = utcMidnight - HOUR;
  return Math.max(1, Math.ceil((midnight - now.getTime()) / 1000));
}

const edgeTtl = (now) => Math.min(86400, secondsToMadridMidnight(now));

// Sent to the client
export function concertsCacheControl(now) {
  const n = edgeTtl(now);
  return `public, max-age=${Math.min(300, n)}, s-maxage=${n}, stale-while-revalidate=300`;
}

// Of the copy kept in the Cache API (never served as is)
export function storedCacheControl(now) {
  return `public, s-maxage=${edgeTtl(now)}`;
}
