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

export async function fetchConcerts(fetchFn = (...args) => fetch(...args)) {
  let res;
  try {
    res = await fetchFn(API_URL, { headers: { accept: "application/json" } });
  } catch (error) {
    // fetch rejects with TypeError on network failure; navigator.onLine is only a hint
    const offline = error instanceof TypeError || globalThis.navigator?.onLine === false;
    throw offline ? new FetchError(error.message, "offline") : error;
  }
  if (!res.ok) {
    throw new FetchError(`API responded ${res.status}`, "server", res.status);
  }
  let data;
  try {
    data = await res.json();
  } catch {
    throw new FetchError("API response is not JSON", "server", res.status);
  }
  if (!data || !Array.isArray(data.concerts)) {
    throw new FetchError("API response has no concerts list", "server", res.status);
  }
  return data;
}
