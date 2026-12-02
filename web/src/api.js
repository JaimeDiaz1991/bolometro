// Client for the Worker API.
export const API_URL = "/api/concerts";

export async function fetchConcerts(fetchFn = (...args) => fetch(...args)) {
  const res = await fetchFn(API_URL, { headers: { accept: "application/json" } });
  if (!res.ok) {
    throw new Error(`API responded ${res.status}`);
  }
  const data = await res.json();
  if (!data || !Array.isArray(data.concerts)) {
    throw new Error("API response has no concerts list");
  }
  return data;
}
