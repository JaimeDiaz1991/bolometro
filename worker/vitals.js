// BOLO-97: anonymous real-user Core Web Vitals (RUM). Allowlist validation and aggregation into daily histograms.
// No single value, IP, user agent or identifier is stored: only counters per day (Europe/Madrid) x route x device x metric.
export const METRICS = ["LCP", "INP", "CLS"];
export const RATINGS = ["good", "needs-improvement", "poor"];
export const ROUTES = ["/", "/bands/:slug", "/styles/:slug", "/conciertos/:slug", "/favorites", "/metrics", "/accesibilidad", "/privacidad", "/entradas", "other"];
export const DEVICES = ["mobile", "desktop"];
export const NAVS = ["navigate", "reload", "back-forward", "prerender"];
export const PHASES = ["ttfb", "load-delay", "load-time", "render-delay", "input-delay", "processing", "presentation-delay"];
export const ELEMENTS = ["img", "text", "other"];
export const MAX_VITALS_BODY = 512;
export const RETENTION_DAYS = 30;
export const MIN_SAMPLES = 5;
// Daily cap per series (metric x route x device): stops one client from flooding the histogram
export const MAX_VITALS_PER_DAY = 2000;
const KEYS = ["name", "value", "rating", "route", "device", "nav", "attr"];
const MAX_VALUE = { LCP: 60000, INP: 60000, CLS: 10 };

// Upper limit of each bucket (the last one is infinite). `good` and `poor` are the Core Web Vitals thresholds.
export const BUCKETS = {
  LCP: [500, 1000, 1500, 2000, 2500, 3000, 4000, 6000, 10000, Infinity],
  INP: [50, 100, 150, 200, 300, 500, 800, 1500, 3000, Infinity],
  CLS: [0.01, 0.025, 0.05, 0.1, 0.15, 0.25, 0.5, 1, Infinity],
};
export const THRESHOLDS = { LCP: { good: 2500, poor: 4000 }, INP: { good: 200, poor: 500 }, CLS: { good: 0.1, poor: 0.25 } };

/** Parsed JSON -> { vital } or { error }. Any key or value outside the allowlist is rejected. */
export function validateVital(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "Invalid vital" };
  if (Object.keys(body).some((k) => !KEYS.includes(k))) return { error: "Unknown property" };
  const { name, value, rating, route, device, nav, attr } = body;
  if (!METRICS.includes(name)) return { error: "Invalid name" };
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > MAX_VALUE[name]) return { error: "Invalid value" };
  if (!RATINGS.includes(rating)) return { error: "Invalid rating" };
  if (!ROUTES.includes(route)) return { error: "Invalid route" };
  if (!DEVICES.includes(device)) return { error: "Invalid device" };
  const vital = { name, value, rating, route, device };
  if (nav !== undefined) {
    if (!NAVS.includes(nav)) return { error: "Invalid nav" };
    vital.nav = nav;
  }
  if (attr !== undefined) {
    if (!attr || typeof attr !== "object" || Array.isArray(attr)) return { error: "Invalid attr" };
    if (Object.keys(attr).some((k) => k !== "phase" && k !== "element")) return { error: "Unknown attr" };
    if (attr.phase !== undefined && !PHASES.includes(attr.phase)) return { error: "Invalid attr" };
    if (attr.element !== undefined && !ELEMENTS.includes(attr.element)) return { error: "Invalid attr" };
    vital.attr = { ...attr };
  }
  return { vital };
}

const bucketIndex = (name, value) => BUCKETS[name].findIndex((limit) => value <= limit);

/** Rating by the official thresholds (the server does not trust the client's rating when aggregating). */
export function rate(name, value) {
  const { good, poor } = THRESHOLDS[name];
  return value <= good ? "good" : value > poor ? "poor" : "needs-improvement";
}

/** Drops the days before the retention window (new object). */
export function pruneVitals(store, today) {
  const toTime = (day) => {
    const [y, m, d] = day.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  const limit = toTime(today) - (RETENTION_DAYS - 1) * 86_400_000;
  return Object.fromEntries(Object.entries(store ?? {}).filter(([day]) => toTime(day) >= limit));
}

/** Returns the store with the metric applied (input is not mutated), pruned to 30 days. */
export function applyVital(store, vital, day) {
  const next = pruneVitals(store, day);
  const key = `${vital.name}|${vital.route}|${vital.device}`;
  const series = { ...(next[day]?.[key] ?? { n: 0, sum: 0, good: 0, ni: 0, poor: 0, buckets: BUCKETS[vital.name].map(() => 0), phases: {} }) };
  series.buckets = [...series.buckets];
  series.phases = { ...series.phases };
  series.n++;
  series.sum = Math.round((series.sum + vital.value) * 1e4) / 1e4;
  series.buckets[bucketIndex(vital.name, vital.value)]++;
  const r = rate(vital.name, vital.value);
  if (r === "good") series.good++;
  else if (r === "poor") series.poor++;
  else series.ni++;
  if (vital.attr?.phase) series.phases[vital.attr.phase] = (series.phases[vital.attr.phase] ?? 0) + 1;
  next[day] = { ...next[day], [key]: series };
  return next;
}

/** Percentile `p` (0..1) by linear interpolation inside the bucket; null without samples. The last (infinite) bucket returns its lower bound. */
export function percentile(bounds, counts, p) {
  const total = counts.reduce((a, b) => a + b, 0);
  if (!total) return null;
  const target = total * p;
  let seen = 0;
  for (let i = 0; i < counts.length; i++) {
    if (counts[i] > 0 && seen + counts[i] >= target) {
      const lower = i === 0 ? 0 : bounds[i - 1];
      if (!Number.isFinite(bounds[i])) return lower;
      return lower + ((target - seen) / counts[i]) * (bounds[i] - lower);
    }
    seen += counts[i];
  }
  return null;
}

const round = (name, n) => (n === null ? null : name === "CLS" ? Math.round(n * 1000) / 1000 : Math.round(n));

/** Store -> { days, series:[{ route, device, metric, points:[{ date, p75, samples, good, ni, poor }] }] }. p75 is null with few samples. */
export function buildVitalsReport(store, minSamples = MIN_SAMPLES) {
  const days = Object.keys(store ?? {}).sort();
  const map = new Map();
  for (const date of days) {
    for (const [key, s] of Object.entries(store[date])) {
      const [metric, route, device] = key.split("|");
      if (!BUCKETS[metric]) continue;
      const id = key;
      if (!map.has(id)) map.set(id, { route, device, metric, points: [] });
      const p75 = s.n >= minSamples ? round(metric, percentile(BUCKETS[metric], s.buckets, 0.75)) : null;
      map.get(id).points.push({ date, p75, samples: s.n, good: s.good, ni: s.ni, poor: s.poor });
    }
  }
  const series = [...map.values()].sort((a, b) => a.route.localeCompare(b.route) || a.device.localeCompare(b.device) || a.metric.localeCompare(b.metric));
  return { days, series };
}

/** True if the series of this vital already reached the daily cap. */
export const vitalLimitReached = (store, vital, day, max = MAX_VITALS_PER_DAY) =>
  (store?.[day]?.[`${vital.name}|${vital.route}|${vital.device}`]?.n ?? 0) >= max;
