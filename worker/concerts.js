// Pure logic of the concerts API (no dependency on the Workers runtime).

/** true if `url` is a string starting with "https://". */
export function isHttps(url) {
  return typeof url === "string" && url.startsWith("https://");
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
    .filter((c) => c.date >= today)
    .sort((a, b) =>
      compare(a.date, b.date) ||
      (a.time == null) - (b.time == null) ||
      compare(a.time ?? "", b.time ?? "") ||
      // Cities are Spanish, so they sort with Spanish rules (accented "A" before "B")
      String(a.city).localeCompare(String(b.city), "es"));
}

/** Body of GET /api/concerts: upcoming concerts with non-https URLs sanitized. */
export function concertsResponse(data, today) {
  const concerts = upcoming(data.concerts ?? [], today).map((c) => ({
    date: c.date,
    time: c.time ?? null,
    doors: c.doors ?? null,
    city: c.city,
    venue: c.venue,
    ticket_url: isHttps(c.ticket_url) ? c.ticket_url : null,
    source: isHttps(c.source) ? c.source : null,
  }));
  return {
    artist: data.artist,
    updated_on: data.updated_on,
    today,
    sources: (data.sources ?? []).filter(isHttps),
    concerts,
  };
}

/** SHA-256 in hex, truncated to 32 characters (crypto.subtle exists in Workers and Node 20+). */
export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

/** true if the If-None-Match header matches `etag` (weak comparison, list and `*`); tolerates null. */
export function etagMatches(header, etag) {
  if (!header || typeof etag !== "string") return false;
  const stripWeak = (e) => e.trim().replace(/^W\//, "");
  if (header.trim() === "*") return true;
  return header.split(",").some((e) => stripWeak(e) === stripWeak(etag));
}

// Data hash memoized per object (the data only change with a new deploy).
const dataHashes = new WeakMap();

/** Cache API key: synthetic GET with the data hash and today's date (Madrid); it rotates by itself at midnight. */
export async function cacheKey(data, today) {
  let hash = dataHashes.get(data);
  if (!hash) {
    hash = await sha256Hex(JSON.stringify(data));
    dataHashes.set(data, hash);
  }
  return new Request(`https://cache.bolometro.invalid/api/concerts/${hash}/${today}`);
}

/** Seconds until the next Europe/Madrid midnight, between 1 and 86400 (23/25 h days are capped). */
export function secondsUntilMadridMidnight(now = new Date()) {
  const today = todayInMadrid(now);
  const [y, m, d] = today.split("-").map(Number);
  const tomorrow = new Date(Date.UTC(y, m - 1, d + 1));
  const tomorrowDate = tomorrow.toISOString().slice(0, 10);
  // Madrid midnight is 00:00 UTC minus the offset (1 h in winter, 2 h in summer)
  for (const offset of [3600_000, 7200_000]) {
    const t = tomorrow.getTime() - offset;
    if (todayInMadrid(new Date(t)) === tomorrowDate && todayInMadrid(new Date(t - 1000)) === today) {
      return Math.min(86400, Math.max(1, Math.ceil((t - now.getTime()) / 1000)));
    }
  }
  return 86400;
}

/** Cache lifetimes: s-maxage reaches at most Madrid midnight; max-age = min(300, s-maxage). */
export function cacheTtl(now = new Date()) {
  const sMaxAge = Math.min(86400, secondsUntilMadridMidnight(now));
  return { sMaxAge, maxAge: Math.min(300, sMaxAge) };
}
