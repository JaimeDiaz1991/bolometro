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

const MAX_IDS = 100; // Worker limit per request
const chunks = (list) => Array.from({ length: Math.ceil(list.length / MAX_IDS) }, (_, i) => list.slice(i * MAX_IDS, (i + 1) * MAX_IDS));
const idsParam = (slugs) => slugs.map(encodeURIComponent).join(",");

/** fetchConcerts(), fetchConcerts({ band, style, bandIds }) or fetchConcerts(fetchFn) / fetchConcerts(query, fetchFn). */
export async function fetchConcerts(query = {}, fetchFn = defaultFetch) {
  if (typeof query === "function") [query, fetchFn] = [{}, query];
  const base = new URLSearchParams();
  if (query?.band) base.set("band", query.band);
  if (query?.style) base.set("style", query.style);
  const one = (extra) => {
    const text = [base.toString(), extra].filter(Boolean).join("&");
    return getJson(text ? `${API_URL}?${text}` : API_URL, fetchFn, hasList("concerts"), "concerts list");
  };
  if (!Array.isArray(query?.bandIds)) return one("");
  // Empty list: no request; more than 100: split into batches and merge
  if (query.bandIds.length === 0) return { concerts: [], notFound: [] };
  const parts = await Promise.all(chunks(query.bandIds).map((ids) => one(`bandIds=${idsParam(ids)}`)));
  if (parts.length === 1) return parts[0];
  return {
    ...parts[0],
    concerts: parts.flatMap((p) => p.concerts).sort((a, b) => String(a.date).localeCompare(String(b.date))),
    notFound: parts.flatMap((p) => p.notFound ?? []),
  };
}

export const fetchBand = (slug, fetchFn = defaultFetch) =>
  getJson(`/api/bands/${encodeURIComponent(slug)}`, fetchFn, hasList("concerts"), "concerts list");
export const fetchStyles = (fetchFn = defaultFetch) => getJson("/api/styles", fetchFn, hasList("styles"), "styles list");

/** fetchBands(), fetchBands({ ids }) or fetchBands(fetchFn) / fetchBands({ ids }, fetchFn). */
export async function fetchBands(query = {}, fetchFn = defaultFetch) {
  if (typeof query === "function") [query, fetchFn] = [{}, query];
  const get = (url) => getJson(url, fetchFn, hasList("bands"), "bands list");
  if (!Array.isArray(query?.ids)) return get("/api/bands");
  if (query.ids.length === 0) return { bands: [], notFound: [] };
  const parts = await Promise.all(chunks(query.ids).map((ids) => get(`/api/bands?ids=${idsParam(ids)}`)));
  if (parts.length === 1) return parts[0];
  return { bands: parts.flatMap((p) => p.bands), notFound: parts.flatMap((p) => p.notFound ?? []) };
}
