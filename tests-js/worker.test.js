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
    expect(res.headers.get("cache-control")).toBe("public, max-age=300");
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
