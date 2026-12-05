// Browser 1 min, edge 10 min (the body changes at Madrid midnight), serve stale for a day while revalidating.
// It lives outside index.js: local workerd (wrangler dev) rejects non-function exports in the Worker entry module.
export const CACHE_CONTROL = "public, max-age=60, s-maxage=600, stale-while-revalidate=86400";
// iCalendar feeds (BOLO-77): 1 h at the edge; clients refresh every 8-24 h anyway.
export const ICAL_CACHE_CONTROL = "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400";
