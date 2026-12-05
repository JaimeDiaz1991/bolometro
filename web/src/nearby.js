// "Near me" (BOLO-74): distances and radius filter, pure. The position of the user lives only in this module's memory:
// it is never written to localStorage, the URL, the analytics or sent to the Worker.
export const RADIUS_OPTIONS = Object.freeze([25, 50, 100]);
export const DEFAULT_RADIUS = 50;

const EARTH_RADIUS_KM = 6371;
const rad = (deg) => (deg * Math.PI) / 180;
const isPoint = (p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lon);

/** Great-circle distance in km between two { lat, lon } points. */
export function haversineKm(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Concerts at `km` or less from `origin` (inclusive). Without coordinates a concert is left out. */
export function withinRadius(concerts, origin, km) {
  if (!isPoint(origin)) return [];
  return concerts.filter((c) => isPoint(c) && haversineKm(origin, c) <= km);
}

/** Coordinates of a city taken from its concerts, or null. */
export function cityOrigin(concerts, city) {
  const hit = concerts.find((c) => c.city === city && isPoint(c));
  return hit ? { lat: hit.lat, lon: hit.lon } : null;
}

/** Cities (sorted) that have coordinates: the possible origins. */
export function originCities(concerts) {
  return [...new Set(concerts.filter(isPoint).map((c) => c.city))].sort((a, b) => a.localeCompare(b, "es"));
}

// Position of the user (memory only)
let userPosition = null;
export const setUserPosition = (point) => { userPosition = isPoint(point) ? { lat: point.lat, lon: point.lon } : null; };
export const getUserPosition = () => userPosition;

/** Origin of a `near` filter ({ city, radius } or { geo: true, radius }) or null. */
export function originOf(near, concerts) {
  if (!near) return null;
  return near.geo ? userPosition : cityOrigin(concerts, near.city);
}

/** Query string -> { city, radius } or null. An invalid radius becomes the default; without city there is no filter. */
export function readNear(search) {
  const params = new URLSearchParams(search ?? "");
  const city = params.get("near") ?? "";
  if (!city) return null;
  const radius = Number(params.get("r"));
  return { city, radius: RADIUS_OPTIONS.includes(radius) ? radius : DEFAULT_RADIUS };
}

/** Adds `near`/`r` to `params` only for a chosen city (the geolocation is never written). */
export function writeNear(params, near) {
  if (!near || near.geo || !near.city) return;
  params.set("near", near.city);
  params.set("r", String(near.radius));
}

/** Position request with the browser API; calls back with { lat, lon } or an error kind. */
export function requestPosition(geolocation, onPosition, onError, timeout = 10000) {
  if (!geolocation?.getCurrentPosition) return onError("unsupported");
  geolocation.getCurrentPosition(
    (pos) => onPosition({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
    (err) => onError(err?.code === 1 ? "denied" : err?.code === 3 ? "timeout" : "unavailable"),
    { enableHighAccuracy: false, timeout, maximumAge: 300000 },
  );
}
