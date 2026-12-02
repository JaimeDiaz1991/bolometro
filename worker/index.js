// Entrada del Worker: /api/* lo resuelve aquí; el resto lo sirve env.ASSETS (dist/, salida de Vite).
import datosPorDefecto from "../data/conciertos-itaca-band.json";
import { hoyEnMadrid, respuestaConciertos } from "./conciertos.js";

const CABECERAS_JSON = { "content-type": "application/json; charset=utf-8" };

function json(cuerpo, status, cabeceras = {}) {
  return new Response(JSON.stringify(cuerpo), { status, headers: { ...CABECERAS_JSON, ...cabeceras } });
}

/**
 * Atiende una petición. `opciones` permite inyectar la hora y los datos en los tests.
 */
export async function manejar(request, env, { ahora = new Date(), datos = datosPorDefecto } = {}) {
  const { pathname } = new URL(request.url);

  if (pathname === "/api/conciertos") {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return json({ error: "Método no permitido" }, 405, { allow: "GET, HEAD" });
    }
    const cuerpo = JSON.stringify(respuestaConciertos(datos, hoyEnMadrid(ahora)));
    return new Response(request.method === "HEAD" ? null : cuerpo, {
      status: 200,
      headers: { ...CABECERAS_JSON, "cache-control": "public, max-age=300" },
    });
  }

  if (pathname.startsWith("/api/")) {
    return json({ error: "No encontrado" }, 404);
  }

  return env.ASSETS.fetch(request);
}

export default {
  fetch(request, env) {
    return manejar(request, env);
  },
};
