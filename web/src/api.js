// Client for the Worker API.
import { todayInMadrid } from "./shared/dates.ts";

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
  // BOLO-179: saved copy served by the service worker; past shows (real Madrid date) are not offered as upcoming
  if (res.headers?.get("x-bolo-offline")) {
    data.offline = true;
    if (data.concerts) data.concerts = data.concerts.filter((c) => c.date >= todayInMadrid());
  }
  return data;
}

const defaultFetch = (...args) => fetch(...args);
const hasList = (key) => (data) => Boolean(data) && Array.isArray(data[key]);

const MAX_BAND_IDS = 100; // limit of the Worker per request

// Concerts of those bands only, in batches; no ids => no request
async function fetchByBandIds(ids, fetchFn) {
  const batches = [];
  for (let i = 0; i < ids.length; i += MAX_BAND_IDS) batches.push(ids.slice(i, i + MAX_BAND_IDS));
  const answers = await Promise.all(batches.map((batch) =>
    getJson(`${API_URL}?bandIds=${batch.map(encodeURIComponent).join(",")}`, fetchFn, hasList("concerts"), "concerts list")));
  if (answers.length === 1) return answers[0];
  return {
    ...answers[0],
    concerts: answers.flatMap((a) => a.concerts).sort((a, b) => a.date.localeCompare(b.date)),
    sources: [...new Set(answers.flatMap((a) => a.sources ?? []))],
    updated_on: answers.map((a) => a.updated_on).filter(Boolean).sort()[0],
    notFound: answers.flatMap((a) => a.notFound ?? []),
  };
}

/** fetchConcerts(), fetchConcerts({ band, style }) or fetchConcerts(fetchFn) / fetchConcerts(query, fetchFn). */
export function fetchConcerts(query = {}, fetchFn = defaultFetch) {
  if (typeof query === "function") [query, fetchFn] = [{}, query];
  if (query?.bandIds) return fetchByBandIds(query.bandIds, fetchFn);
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
export const fetchRumors = (fetchFn = defaultFetch) => getJson("/api/rumors?all=1", fetchFn, hasList("rumors"), "rumors list");
export const fetchStyles = (fetchFn = defaultFetch) => getJson("/api/styles", fetchFn, hasList("styles"), "styles list");
export const fetchMetrics = (fetchFn = defaultFetch) => getJson("/api/metrics", fetchFn, (d) => Boolean(d) && typeof d.visits === "number", "metrics");
export const fetchVitals = (fetchFn = defaultFetch) => getJson("/api/vitals", fetchFn, (d) => Boolean(d) && Array.isArray(d.series), "vitals");
export const fetchBands = (fetchFn = defaultFetch) => getJson("/api/bands", fetchFn, hasList("bands"), "bands list");
