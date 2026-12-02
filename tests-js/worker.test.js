// Enrutado y cabeceras del Worker, llamando a su fetch con Request/Response nativos y un ASSETS falso.
import { describe, expect, it, vi } from "vitest";
import worker, { handle } from "../worker/index.js";
import realData from "../data/concerts-itaca-band.json";

const BASE = "https://bolometro.example";
const JSON_TYPE = "application/json; charset=utf-8";

function fakeEnv() {
  return { ASSETS: { fetch: vi.fn(async () => new Response("asset", { status: 200 })) } };
}

const DATA = {
  artist: "Itaca Band",
  updated_on: "2026-12-02",
  sources: ["https://ejemplo.org/agenda", "http://insegura.org"],
  concerts: [
    { date: "2026-12-01", time: null, city: "Pasada", venue: "R", ticket_url: null,
      source: "https://ejemplo.org/agenda", checked_on: "2026-12-02" },
    { date: "2026-12-02", time: "21:00", city: "Hoy", venue: "R", ticket_url: "http://x.org",
      source: "https://ejemplo.org/agenda", checked_on: "2026-12-02" },
  ],
};

// 23:30 UTC del 1 de diciembre = 00:30 del 2 en Madrid
const NOW = new Date("2026-12-01T23:30:00Z");

describe("GET /api/concerts", () => {
  it("responde 200 con JSON, cabeceras y solo conciertos de hoy (Madrid) en adelante", async () => {
    const env = fakeEnv();
    const res = await handle(new Request(`${BASE}/api/concerts`), env, { now: NOW, data: DATA });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe(JSON_TYPE);
    expect(res.headers.get("cache-control")).toBe("public, max-age=300");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    const body = await res.json();
    expect(body.today).toBe("2026-12-02");
    expect(body.concerts.map((c) => c.city)).toEqual(["Hoy"]);
    expect(body.concerts[0].ticket_url).toBeNull();
    expect(body.sources).toEqual(["https://ejemplo.org/agenda"]);
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it("contrato: claves exactas de la respuesta y de cada concierto", async () => {
    const res = await handle(new Request(`${BASE}/api/concerts`), fakeEnv(), { now: NOW, data: DATA });
    const body = await res.json();
    expect(Object.keys(body).sort()).toEqual(["artist", "concerts", "sources", "today", "updated_on"]);
    for (const c of body.concerts) {
      expect(Object.keys(c).sort()).toEqual(["city", "date", "source", "ticket_url", "time", "venue"]);
    }
  });

  it("con los datos reales responde y todas las URLs son https", async () => {
    const res = await worker.fetch(new Request(`${BASE}/api/concerts`), fakeEnv());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.artist).toBe(realData.artist);
    expect(body.sources.length).toBeGreaterThan(0);
    for (const s of body.sources) expect(s).toMatch(/^https:\/\//);
    for (const c of body.concerts) {
      expect(c.date >= body.today).toBe(true);
      expect(c.source).toMatch(/^https:\/\//);
      if (c.ticket_url !== null) expect(c.ticket_url).toMatch(/^https:\/\//);
    }
    const dates = body.concerts.map((c) => c.date);
    expect(dates).toEqual([...dates].sort());
  });

  it("con los datos reales y una fecha anterior a todos, devuelve todos", async () => {
    // El día del primer concierto a las 10:00Z (ya es ese día en Madrid): no caduca al cambiar los datos
    const first = realData.concerts.map((c) => c.date).sort()[0];
    const res = await handle(new Request(`${BASE}/api/concerts`), fakeEnv(),
      { now: new Date(`${first}T10:00:00Z`) });
    const body = await res.json();
    expect(body.concerts).toHaveLength(realData.concerts.length);
  });

  it("ignora la query string", async () => {
    const res = await handle(new Request(`${BASE}/api/concerts?x=1`), fakeEnv(), { now: NOW, data: DATA });
    expect(res.status).toBe(200);
  });
});

describe("otros métodos y rutas de la API", () => {
  it("HEAD responde 200 sin cuerpo y con las mismas cabeceras", async () => {
    const res = await handle(new Request(`${BASE}/api/concerts`, { method: "HEAD" }), fakeEnv(),
      { now: NOW, data: DATA });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe(JSON_TYPE);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await res.text()).toBe("");
  });

  it("POST responde 405 con Allow, nosniff y sin cache-control", async () => {
    const env = fakeEnv();
    const res = await handle(new Request(`${BASE}/api/concerts`, { method: "POST", body: "{}" }), env);
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("GET, HEAD");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("cache-control")).toBeNull();
    expect(await res.json()).toEqual({ error: "Method not allowed" });
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it("otra ruta /api/* responde 404 JSON con nosniff", async () => {
    const env = fakeEnv();
    const res = await handle(new Request(`${BASE}/api/otra`), env);
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toBe(JSON_TYPE);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await res.json()).toEqual({ error: "Not found" });
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it("la ruta antigua /api/conciertos responde 404 JSON", async () => {
    const env = fakeEnv();
    const res = await handle(new Request(`${BASE}/api/conciertos`), env, { now: NOW, data: DATA });
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toBe(JSON_TYPE);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await res.json()).toEqual({ error: "Not found" });
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it.each(["/api/concerts/", "/api/concerts/x"])("%s (barra final o subruta) responde 404 JSON sin ASSETS",
    async (path) => {
      const env = fakeEnv();
      const res = await handle(new Request(`${BASE}${path}`), env, { now: NOW, data: DATA });
      expect(res.status).toBe(404);
      expect(res.headers.get("content-type")).toBe(JSON_TYPE);
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
      expect(await res.json()).toEqual({ error: "Not found" });
      expect(env.ASSETS.fetch).not.toHaveBeenCalled();
    });
});

describe("assets", () => {
  it.each(["/", "/assets/x.js", "/apifake"])("%s delega en env.ASSETS.fetch", async (path) => {
    const env = fakeEnv();
    const request = new Request(`${BASE}${path}`);
    const res = await worker.fetch(request, env);
    expect(env.ASSETS.fetch).toHaveBeenCalledWith(request);
    expect(await res.text()).toBe("asset");
  });
});
