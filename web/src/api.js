// Cliente de la API del Worker.
export const API_URL = "/api/concerts";

export async function fetchConcerts(fetchFn = (...args) => fetch(...args)) {
  const res = await fetchFn(API_URL, { headers: { accept: "application/json" } });
  if (!res.ok) {
    throw new Error(`La API respondió ${res.status}`);
  }
  const data = await res.json();
  if (!data || !Array.isArray(data.concerts)) {
    throw new Error("La respuesta de la API no trae la lista de conciertos");
  }
  return data;
}
