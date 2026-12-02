// Entrada del Worker: /api/* lo resuelve aquí; el resto lo sirve env.ASSETS (dist/, salida de Vite).
import datosPorDefecto from "../data/conciertos-itaca-band.json";
import {
  claveCache, coincideEtag, hoyEnMadrid, respuestaConciertos, segundosHastaMedianoche, sha256Hex,
} from "./conciertos.js";

const CABECERAS_JSON = { "content-type": "application/json; charset=utf-8" };

function json(cuerpo, status, cabeceras = {}) {
  return new Response(JSON.stringify(cuerpo), { status, headers: { ...CABECERAS_JSON, ...cabeceras } });
}

/** Cabeceras de la respuesta: s-maxage llega como mucho a la medianoche de Madrid; max-age = min(300, s-maxage). */
function cabecerasCache(ahora, etag) {
  const sMaxAge = segundosHastaMedianoche(ahora);
  const maxAge = Math.min(300, sMaxAge);
  return {
    ...CABECERAS_JSON,
    "cache-control": `public, max-age=${maxAge}, s-maxage=${sMaxAge}, stale-while-revalidate=300`,
    etag,
  };
}

/** GET/HEAD /api/conciertos con Cache API (clave = hash de datos + hoy), ETag y 304. */
async function respuestaCacheada(request, { ahora, datos, cache, ctx }) {
  const hoy = hoyEnMadrid(ahora);
  const clave = cache ? await claveCache(datos, hoy) : null;

  let cuerpo;
  let etag;
  // Una caché que falla o una copia inválida (sin etag) se tratan como fallo de caché
  try {
    const copia = clave ? await cache.match(clave) : undefined;
    const etagCopia = copia?.headers.get("etag");
    if (copia && etagCopia) {
      cuerpo = await copia.text();
      etag = etagCopia;
    }
  } catch {
    cuerpo = undefined;
  }

  if (cuerpo === undefined) {
    cuerpo = JSON.stringify(respuestaConciertos(datos, hoy));
    etag = `"${await sha256Hex(cuerpo)}"`;
    if (clave) {
      const copiaNueva = new Response(cuerpo, {
        status: 200,
        headers: { ...CABECERAS_JSON, "cache-control": `public, s-maxage=${segundosHastaMedianoche(ahora)}`, etag },
      });
      // Nunca dejar que un fallo al guardar rompa la respuesta (put puede lanzar síncrono o rechazar)
      const guardado = Promise.resolve().then(() => cache.put(clave, copiaNueva)).catch(() => {});
      if (ctx?.waitUntil) ctx.waitUntil(guardado);
      else await guardado;
    }
  }

  const cabeceras = cabecerasCache(ahora, etag);
  if (coincideEtag(request.headers.get("if-none-match"), etag)) {
    return new Response(null, { status: 304, headers: { "cache-control": cabeceras["cache-control"], etag } });
  }
  return new Response(request.method === "HEAD" ? null : cuerpo, { status: 200, headers: cabeceras });
}

/**
 * Atiende una petición. `opciones` permite inyectar la hora, los datos y la caché en los tests.
 */
export async function manejar(request, env, {
  ahora = new Date(), datos = datosPorDefecto, cache = globalThis.caches?.default, ctx,
} = {}) {
  const { pathname } = new URL(request.url);

  if (pathname === "/api/conciertos") {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return json({ error: "Método no permitido" }, 405, { allow: "GET, HEAD" });
    }
    return respuestaCacheada(request, { ahora, datos, cache, ctx });
  }

  if (pathname.startsWith("/api/")) {
    return json({ error: "No encontrado" }, 404);
  }

  return env.ASSETS.fetch(request);
}

export default {
  fetch(request, env, ctx) {
    return manejar(request, env, { ctx });
  },
};
