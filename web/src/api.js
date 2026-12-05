// Client for the Worker API.
export const API_URL = "/api/concerts";

/** API failure. kind: "offline" (no network) or "server" (bad answer); status when there was a response. */
export class FetchError extends Error {
  constructor(message, kind, status) {
    super(message);
    this.name = "FetchError";
    this.kind = kind;
    this.status = status;
  }
}

// GET JSON from the API. 404 => kind "notfound"; `valid` checks the shape of the answer
async function getJson(url, fetchFn, valid, what) {
  let res;
  try {
    res = await fetchFn(url, { headers: { accept: "application/json" } });
  } catch (error) {
    // fetch rejects with TypeError on network failure; navigator.onLine is only a hint
    const offline = error instanceof TypeError || globalThis.navigator?.onLine === false;
    throw offline ? new FetchError(error.message, "offline") : error;
  }
  if (!res.ok) {
    throw new FetchError(`API responded ${res.status}`, res.status === 404 ? "notfound" : "server", res.status);
  }
  let data;
  try {
    data = await res.json();
  } catch {
    throw new FetchError("API response is not JSON", "server", res.status);
  }
  if (!valid(data)) {
    throw new FetchError(`API response has no ${what}`, "server", res.status);
  }
  return data;
}

const defaultFetch = (...args) => fetch(...args);
const hasList = (key) => (data) => Boolean(data) && Array.isArray(data[key]);

/** fetchConcerts(), fetchConcerts({ band, style }) or fetchConcerts(fetchFn) / fetchConcerts(query, fetchFn). */
export function fetchConcerts(query = {}, fetchFn = defaultFetch) {
  if (typeof query === "function") [query, fetchFn] = [{}, query];
  const params = new URLSearchParams();
  if (query?.band) params.set("band", query.band);
  if (query?.style) params.set("style", query.style);
  const text = params.toString();
  return getJson(text ? `${API_URL}?${text}` : API_URL, fetchFn, hasList("concerts"), "concerts list");
}

export const fetchBand = (slug, fetchFn = defaultFetch) =>
  getJson(`/api/bands/${encodeURIComponent(slug)}`, fetchFn, hasList("concerts"), "concerts list");
export const fetchConcert = (slug, fetchFn = defaultFetch) =>
  getJson(`/api/concerts/${encodeURIComponent(slug)}`, fetchFn, (d) => Boolean(d) && typeof d.date === "string" && Boolean(d.band), "concert");
export const fetchFestival = (slug, fetchFn = defaultFetch) =>
  getJson(`/api/festivals/${encodeURIComponent(slug)}`, fetchFn, (d) => Boolean(d) && Array.isArray(d.lineup), "festival");
export const fetchStyles = (fetchFn = defaultFetch) => getJson("/api/styles", fetchFn, hasList("styles"), "styles list");
export const fetchMetrics = (fetchFn = defaultFetch) => getJson("/api/metrics", fetchFn, (d) => Boolean(d) && typeof d.visits === "number", "metrics");
export const fetchBands = (fetchFn = defaultFetch) => getJson("/api/bands", fetchFn, hasList("bands"), "bands list");
