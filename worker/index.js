// Entrada del Worker: /api/* lo resuelve aquí; el resto lo sirve env.ASSETS (dist/, salida de Vite).
import defaultData from "../data/concerts-itaca-band.json";
import { concertsResponse, todayInMadrid } from "./concerts.js";

// Todas las respuestas JSON llevan nosniff para que el navegador no reinterprete el contenido
const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "x-content-type-options": "nosniff",
};

function json(body, status, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...headers } });
}

/**
 * Atiende una petición. `options` permite inyectar la hora y los datos en los tests.
 */
export async function handle(request, env, { now = new Date(), data = defaultData } = {}) {
  const { pathname } = new URL(request.url);

  if (pathname === "/api/concerts") {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return json({ error: "Method not allowed" }, 405, { allow: "GET, HEAD" });
    }
    const body = JSON.stringify(concertsResponse(data, todayInMadrid(now)));
    return new Response(request.method === "HEAD" ? null : body, {
      status: 200,
      headers: { ...JSON_HEADERS, "cache-control": "public, max-age=300" },
    });
  }

  if (pathname.startsWith("/api/")) {
    return json({ error: "Not found" }, 404);
  }

  return env.ASSETS.fetch(request);
}

export default {
  fetch(request, env) {
    return handle(request, env);
  },
};
