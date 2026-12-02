// Enrutado y cabeceras del Worker, llamando a su fetch con Request/Response nativos y un ASSETS falso.
import { describe, expect, it, vi } from "vitest";
import worker, { manejar } from "../worker/index.js";
import datosReales from "../data/conciertos-itaca-band.json";

const BASE = "https://bolometro.example";

function envFalso() {
  return { ASSETS: { fetch: vi.fn(async () => new Response("asset", { status: 200 })) } };
}

const DATOS = {
  artista: "Itaca Band",
  actualizado_el: "2026-12-02",
  fuentes: ["https://ejemplo.org/agenda", "http://insegura.org"],
  conciertos: [
    { fecha: "2026-12-01", hora: null, ciudad: "Pasada", recinto: "R", url_entradas: null,
      fuente: "https://ejemplo.org/agenda", comprobado_el: "2026-12-02" },
    { fecha: "2026-12-02", hora: "21:00", ciudad: "Hoy", recinto: "R", url_entradas: "http://x.org",
      fuente: "https://ejemplo.org/agenda", comprobado_el: "2026-12-02" },
  ],
};

// 23:30 UTC del 1 de diciembre = 00:30 del 2 en Madrid
const AHORA = new Date("2026-12-01T23:30:00Z");

describe("GET /api/conciertos", () => {
  it("responde 200 con JSON, cabeceras y solo conciertos de hoy (Madrid) en adelante", async () => {
    const env = envFalso();
    const res = await manejar(new Request(`${BASE}/api/conciertos`), env, { ahora: AHORA, datos: DATOS });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(res.headers.get("cache-control")).toBe("public, max-age=300, s-maxage=84600, stale-while-revalidate=300");
    expect(res.headers.get("etag")).toMatch(/^"[0-9a-f]{32}"$/);
    const cuerpo = await res.json();
    expect(cuerpo.hoy).toBe("2026-12-02");
    expect(cuerpo.conciertos.map((c) => c.ciudad)).toEqual(["Hoy"]);
    expect(cuerpo.conciertos[0].url_entradas).toBeNull();
    expect(cuerpo.fuentes).toEqual(["https://ejemplo.org/agenda"]);
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it("con los datos reales responde y todas las URLs son https", async () => {
    const res = await worker.fetch(new Request(`${BASE}/api/conciertos`), envFalso());
    expect(res.status).toBe(200);
    const cuerpo = await res.json();
    expect(cuerpo.artista).toBe(datosReales.artista);
    expect(cuerpo.fuentes.length).toBeGreaterThan(0);
    for (const f of cuerpo.fuentes) expect(f.startsWith("https://")).toBe(true);
    for (const c of cuerpo.conciertos) {
      expect(c.fecha >= cuerpo.hoy).toBe(true);
      expect(c.fuente.startsWith("https://")).toBe(true);
      if (c.url_entradas !== null) expect(c.url_entradas.startsWith("https://")).toBe(true);
    }
    const fechas = cuerpo.conciertos.map((c) => c.fecha);
    expect(fechas).toEqual([...fechas].sort());
  });

  it("con los datos reales y una fecha anterior a todos, devuelve todos", async () => {
    const res = await manejar(new Request(`${BASE}/api/conciertos`), envFalso(),
      { ahora: new Date("2026-12-02T10:00:00Z") });
    const cuerpo = await res.json();
    expect(cuerpo.conciertos).toHaveLength(datosReales.conciertos.length);
  });

  it("ignora la query string", async () => {
    const res = await manejar(new Request(`${BASE}/api/conciertos?x=1`), envFalso(), { ahora: AHORA, datos: DATOS });
    expect(res.status).toBe(200);
  });
});

// Caché falsa con la interfaz mínima { match, put }, basada en Map (en Node no existe `caches`).
function cacheFalsa() {
  const mapa = new Map();
  return {
    mapa,
    match: vi.fn(async (req) => mapa.get(req.url)?.clone()),
    put: vi.fn(async (req, res) => { mapa.set(req.url, res); }),
  };
}

const get = (cabeceras = {}, ruta = "/api/conciertos", method = "GET") =>
  new Request(`${BASE}${ruta}`, { method, headers: cabeceras });

describe("caché de /api/conciertos", () => {
  it("el segundo GET sale de la caché (un solo put), con el mismo ETag y cuerpo; ?x=1 usa la misma clave", async () => {
    const cache = cacheFalsa();
    const op = { ahora: AHORA, datos: DATOS, cache };
    const r1 = await manejar(get(), envFalso(), op);
    const r2 = await manejar(get({}, "/api/conciertos?x=1"), envFalso(), op);
    expect(cache.put).toHaveBeenCalledTimes(1);
    expect(r2.headers.get("etag")).toBe(r1.headers.get("etag"));
    expect(await r2.text()).toBe(await r1.text());
  });

  it("If-None-Match con el ETag da 304 sin cuerpo; con otro da 200", async () => {
    const op = { ahora: AHORA, datos: DATOS, cache: cacheFalsa() };
    const r1 = await manejar(get(), envFalso(), op);
    const etag = r1.headers.get("etag");
    const r304 = await manejar(get({ "if-none-match": etag }), envFalso(), op);
    expect(r304.status).toBe(304);
    expect(await r304.text()).toBe("");
    expect(r304.headers.get("etag")).toBe(etag);
    expect(r304.headers.get("cache-control")).toBe(r1.headers.get("cache-control"));
    const r200 = await manejar(get({ "if-none-match": '"otro"' }), envFalso(), op);
    expect(r200.status).toBe(200);
  });

  it("HEAD da las mismas cabeceras que GET sin cuerpo; con If-None-Match da 304", async () => {
    const op = { ahora: AHORA, datos: DATOS, cache: cacheFalsa() };
    const g = await manejar(get(), envFalso(), op);
    const h = await manejar(get({}, "/api/conciertos", "HEAD"), envFalso(), op);
    expect(h.status).toBe(200);
    expect(await h.text()).toBe("");
    expect(h.headers.get("etag")).toBe(g.headers.get("etag"));
    expect(h.headers.get("cache-control")).toBe(g.headers.get("cache-control"));
    const h304 = await manejar(get({ "if-none-match": g.headers.get("etag") }, "/api/conciertos", "HEAD"),
      envFalso(), op);
    expect(h304.status).toBe(304);
  });

  it("POST sigue dando 405 sin tocar la caché", async () => {
    const cache = cacheFalsa();
    const res = await manejar(new Request(`${BASE}/api/conciertos`, { method: "POST", body: "{}" }), envFalso(),
      { ahora: AHORA, datos: DATOS, cache });
    expect(res.status).toBe(405);
    expect(cache.match).not.toHaveBeenCalled();
    expect(cache.put).not.toHaveBeenCalled();
  });

  it("si cambian los datos, cambia la clave y el ETag y no se reutiliza la copia", async () => {
    const cache = cacheFalsa();
    const r1 = await manejar(get(), envFalso(), { ahora: AHORA, datos: DATOS, cache });
    const datos2 = { ...DATOS, conciertos: [{ ...DATOS.conciertos[1], ciudad: "Otra" }] };
    const r2 = await manejar(get(), envFalso(), { ahora: AHORA, datos: datos2, cache });
    expect(cache.put).toHaveBeenCalledTimes(2);
    expect(r2.headers.get("etag")).not.toBe(r1.headers.get("etag"));
    expect((await r2.json()).conciertos[0].ciudad).toBe("Otra");
  });

  it("medianoche de Madrid: con la caché poblada no sale el concierto de ayer ni vale el ETag de ayer", async () => {
    const cache = cacheFalsa();
    const datos = { ...DATOS, conciertos: [DATOS.conciertos[0], DATOS.conciertos[1]] };
    const antes = await manejar(get(), envFalso(), { ahora: new Date("2026-12-01T22:30:00Z"), datos, cache });
    const cuerpoAntes = await antes.json();
    expect(cuerpoAntes.hoy).toBe("2026-12-01");
    expect(cuerpoAntes.conciertos.map((c) => c.ciudad)).toEqual(["Pasada", "Hoy"]);
    expect(antes.headers.get("cache-control")).toBe("public, max-age=300, s-maxage=1800, stale-while-revalidate=300");

    const despues = await manejar(get({ "if-none-match": antes.headers.get("etag") }), envFalso(),
      { ahora: AHORA, datos, cache });
    expect(despues.status).toBe(200);
    const cuerpo = await despues.json();
    expect(cuerpo.hoy).toBe("2026-12-02");
    expect(cuerpo.conciertos.map((c) => c.ciudad)).toEqual(["Hoy"]);
    expect(despues.headers.get("etag")).not.toBe(antes.headers.get("etag"));
  });

  it("la copia guardada lleva cache-control con s-maxage hasta medianoche", async () => {
    const cache = cacheFalsa();
    await manejar(get(), envFalso(), { ahora: new Date("2026-12-01T22:30:00Z"), datos: DATOS, cache });
    const guardada = cache.put.mock.calls[0][1];
    expect(guardada.headers.get("cache-control")).toBe("public, s-maxage=1800");
  });

  it("si cache.match lanza, responde 200 calculando (con y sin ctx)", async () => {
    const cache = { match: vi.fn(async () => { throw new Error("boom"); }), put: vi.fn(async () => {}) };
    const ctx = { waitUntil: vi.fn() };
    for (const c of [undefined, ctx]) {
      const res = await manejar(get(), envFalso(), { ahora: AHORA, datos: DATOS, cache, ctx: c });
      expect(res.status).toBe(200);
      expect((await res.json()).hoy).toBe("2026-12-02");
    }
  });

  it("si cache.put lanza (síncrono o async), responde 200 (con y sin ctx)", async () => {
    const puts = [async () => { throw new Error("boom"); }, () => { throw new Error("boom"); }];
    for (const put of puts) {
      for (const ctx of [undefined, { waitUntil: vi.fn() }]) {
        const cache = { match: vi.fn(async () => undefined), put: vi.fn(put) };
        const res = await manejar(get(), envFalso(), { ahora: AHORA, datos: DATOS, cache, ctx });
        expect(res.status).toBe(200);
      }
    }
  });

  it("copia cacheada sin etag = fallo de caché: recalcula con 200", async () => {
    const cache = { match: vi.fn(async () => new Response("{}", { status: 200 })), put: vi.fn(async () => {}) };
    const res = await manejar(get({ "if-none-match": '"x"' }), envFalso(), { ahora: AHORA, datos: DATOS, cache });
    expect(res.status).toBe(200);
    expect(res.headers.get("etag")).toMatch(/^"[0-9a-f]{32}"$/);
    expect((await res.json()).hoy).toBe("2026-12-02");
  });

  it("max-age = min(300, s-maxage) cuando queda poco para la medianoche", async () => {
    const res = await manejar(get(), envFalso(), { ahora: new Date("2026-12-01T22:58:00Z"), datos: DATOS });
    expect(res.headers.get("cache-control")).toBe("public, max-age=120, s-maxage=120, stale-while-revalidate=300");
  });

  it("sin caché disponible responde 200; y usa ctx.waitUntil para el put", async () => {
    const sin = await manejar(get(), envFalso(), { ahora: AHORA, datos: DATOS, cache: undefined });
    expect(sin.status).toBe(200);
    const cache = cacheFalsa();
    const ctx = { waitUntil: vi.fn() };
    await manejar(get(), envFalso(), { ahora: AHORA, datos: DATOS, cache, ctx });
    expect(ctx.waitUntil).toHaveBeenCalledTimes(1);
  });
});

describe("otros métodos y rutas de la API", () => {
  it("HEAD responde 200 sin cuerpo y con las mismas cabeceras", async () => {
    const res = await manejar(new Request(`${BASE}/api/conciertos`, { method: "HEAD" }), envFalso(),
      { ahora: AHORA, datos: DATOS });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(await res.text()).toBe("");
  });

  it("POST responde 405 con Allow", async () => {
    const env = envFalso();
    const res = await manejar(new Request(`${BASE}/api/conciertos`, { method: "POST", body: "{}" }), env);
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("GET, HEAD");
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it("otra ruta /api/* responde 404 JSON", async () => {
    const env = envFalso();
    const res = await manejar(new Request(`${BASE}/api/otra`), env);
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(await res.json()).toHaveProperty("error");
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it("/api/conciertos/ con barra final o subrutas no son el endpoint", async () => {
    const res = await manejar(new Request(`${BASE}/api/conciertos/x`), envFalso());
    expect(res.status).toBe(404);
  });
});

describe("assets", () => {
  it.each(["/", "/assets/x.js", "/apifake"])("%s delega en env.ASSETS.fetch", async (ruta) => {
    const env = envFalso();
    const peticion = new Request(`${BASE}${ruta}`);
    const res = await worker.fetch(peticion, env);
    expect(env.ASSETS.fetch).toHaveBeenCalledWith(peticion);
    expect(await res.text()).toBe("asset");
  });
});
