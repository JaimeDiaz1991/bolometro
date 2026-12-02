// Cliente de la API del Worker.
export const URL_API = "/api/conciertos";

export async function obtenerConciertos(fetchFn = (...args) => fetch(...args)) {
  const res = await fetchFn(URL_API, { headers: { accept: "application/json" } });
  if (!res.ok) {
    throw new Error(`La API respondió ${res.status}`);
  }
  const datos = await res.json();
  if (!datos || !Array.isArray(datos.conciertos)) {
    throw new Error("La respuesta de la API no trae la lista de conciertos");
  }
  return datos;
}
