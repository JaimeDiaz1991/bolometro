// Pure logic of the concerts API (no dependency on the Workers runtime).

/** true if `url` is a string starting with "https://". */
export function isHttps(url) {
  return typeof url === "string" && url.startsWith("https://");
}

/** Closed list of concert statuses (same as STATUSES in src/concerts.py). */
export const STATUSES = ["sold_out", "cancelled", "postponed", "free"];

/** The status if it is one of STATUSES, otherwise null (no garbage is propagated). */
export function normalizeStatus(value) {
  return STATUSES.includes(value) ? value : null;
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
    checked_on: c.checked_on ?? null,
    status: normalizeStatus(c.status),
  }));
  return {
    artist: data.artist,
    updated_on: data.updated_on,
    today,
    sources: (data.sources ?? []).filter(isHttps),
    concerts,
  };
}
