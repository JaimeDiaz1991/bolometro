// Enrutado y cabeceras del Worker, llamando a su fetch con Request/Response nativos y un ASSETS falso.
import { describe, expect, it, vi } from "vitest";
import worker, { handle } from "../worker/index.js";
import { createRepository } from "../worker/repository.js";
import { bands as realBands } from "../worker/data-index.generated.js";

// Every real concert of every band (the data grows with each band added)
const realConcerts = realBands.flatMap((b) => b.concerts);

const BASE = "https://bolometro.example";
const JSON_TYPE = "application/json; charset=utf-8";

function fakeEnv() {
  return { ASSETS: { fetch: vi.fn(async () => new Response("asset", { status: 200 })) } };
}

const DATA = {
  name: "Itaca Band",
  updated_on: "2026-12-02",
  sources: ["https://example.org/agenda", "http://insegura.org"],
  concerts: [
    { date: "2026-12-01", time: null, city: "Past", venue: "R", ticket_url: null,
      source: "https://example.org/agenda", checked_on: "2026-12-02" },
    { date: "2026-12-02", time: "21:00", doors: "20:00", status: "sold_out", city: "Today", venue: "R", ticket_url: "http://x.org",
      source: "https://example.org/agenda", checked_on: "2026-12-02" },
  ],
};

// 23:30 UTC on 1 December = 00:30 on the 2nd in Madrid
const repository = createRepository({ bands: [{ slug: "test-band", ...DATA }], styles: [] });
const NOW = new Date("2026-12-01T23:30:00Z");

describe("GET /api/concerts", () => {
  it("answers 200 with JSON, headers and only concerts from today (Madrid) on", async () => {
    const env = fakeEnv();
    const res = await handle(new Request(`${BASE}/api/concerts`), env, { now: NOW, repository });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe(JSON_TYPE);
    expect(res.headers.get("cache-control")).toBe("public, max-age=300, s-maxage=84600, stale-while-revalidate=300");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    const body = await res.json();
    expect(body.today).toBe("2026-12-02");
    expect(body.concerts.map((c) => c.city)).toEqual(["Today"]);
    expect(body.concerts[0].ticket_url).toBeNull();
    expect(body.concerts[0].doors).toBe("20:00");
    expect(body.concerts[0].status).toBe("sold_out");
    expect(body.sources).toEqual(["https://example.org/agenda"]);
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it("contract: exact keys of the response and of each concert", async () => {
    const res = await handle(new Request(`${BASE}/api/concerts`), fakeEnv(), { now: NOW, repository });
    const body = await res.json();
    expect(Object.keys(body).sort()).toEqual(["artist", "concerts", "sources", "today", "updated_on"]);
    for (const c of body.concerts) {
      expect(Object.keys(c).sort()).toEqual(["announcedOn", "area", "band", "checked_on", "city", "date", "date_confirmed", "date_end", "doors", "festival", "history", "lat", "lon", "notes", "previous_venue", "price", "sale", "slug", "source", "status", "ticket_check", "ticket_note", "ticket_url", "time", "venue"]);
    }
  });

  it("with the real data it answers and every URL is https", async () => {
    const res = await worker.fetch(new Request(`${BASE}/api/concerts`), fakeEnv());
    expect(res.status).toBe(200);
    const body = await res.json();
    // artist and sources only come with a single band: with several, the listing is the whole catalog
    expect(body.artist).toBe(realBands.length === 1 ? realBands[0].name : null);
    for (const s of body.sources) expect(s).toMatch(/^https:\/\//);
    for (const c of body.concerts) {
      expect(c.date >= body.today).toBe(true);
      expect(c.source).toMatch(/^https:\/\//);
      if (c.ticket_url !== null) expect(c.ticket_url).toMatch(/^https:\/\//);
    }
    const dates = body.concerts.map((c) => c.date);
    expect(dates).toEqual([...dates].sort());
  });

  it("with the real data every concert has coordinates in Spain (BOLO-74)", async () => {
    const body = await (await worker.fetch(new Request(`${BASE}/api/concerts`), fakeEnv())).json();
    expect(body.concerts.length).toBeGreaterThan(0);
    for (const c of body.concerts) {
      expect(c.lat).toBeGreaterThan(27);
      expect(c.lat).toBeLessThan(44);
      expect(c.lon).toBeGreaterThan(-19);
      expect(c.lon).toBeLessThan(5);
    }
  });

  it("with the real data and a date before all of them, returns all of them", async () => {
    // The day of the first concert at 10:00Z (already that day in Madrid): does not expire when the data changes
    const first = realConcerts.map((c) => c.date).sort()[0];
    const res = await handle(new Request(`${BASE}/api/concerts`), fakeEnv(),
      { now: new Date(`${first}T10:00:00Z`) });
    const body = await res.json();
    expect(body.concerts).toHaveLength(realConcerts.length);
  });

  it("ignores the query string", async () => {
    const res = await handle(new Request(`${BASE}/api/concerts?x=1`), fakeEnv(), { now: NOW, repository });
    expect(res.status).toBe(200);
  });
});

describe("other methods and API routes", () => {
  it("HEAD answers 200 with no body and the same headers", async () => {
    const res = await handle(new Request(`${BASE}/api/concerts`, { method: "HEAD" }), fakeEnv(),
      { now: NOW, repository });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe(JSON_TYPE);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await res.text()).toBe("");
  });

  it("POST answers 405 with Allow, nosniff and no cache-control", async () => {
    const env = fakeEnv();
    const res = await handle(new Request(`${BASE}/api/concerts`, { method: "POST", body: "{}" }), env);
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("GET, HEAD");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("cache-control")).toBeNull();
    expect(await res.json()).toEqual({ error: "Method not allowed" });
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it("any other /api/* route answers a JSON 404 with nosniff", async () => {
    const env = fakeEnv();
    const res = await handle(new Request(`${BASE}/api/other`), env);
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toBe(JSON_TYPE);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await res.json()).toEqual({ error: "Not found" });
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it("the old /api/conciertos route answers a JSON 404", async () => {
    const env = fakeEnv();
    const res = await handle(new Request(`${BASE}/api/conciertos`), env, { now: NOW, repository });
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toBe(JSON_TYPE);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await res.json()).toEqual({ error: "Not found" });
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it.each(["/api/concerts/", "/api/concerts/x"])("%s (trailing slash or subpath) answers a JSON 404 without ASSETS",
    async (path) => {
      const env = fakeEnv();
      const res = await handle(new Request(`${BASE}${path}`), env, { now: NOW, repository });
      expect(res.status).toBe(404);
      expect(res.headers.get("content-type")).toBe(JSON_TYPE);
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
      expect(await res.json()).toEqual({ error: "Not found" });
      expect(env.ASSETS.fetch).not.toHaveBeenCalled();
    });
});

describe("assets", () => {
  it.each(["/assets/x.js", "/apifake", "/bands", "/bands/a.b"])("%s delegates to env.ASSETS.fetch", async (path) => {
    const env = fakeEnv();
    const request = new Request(`${BASE}${path}`);
    const res = await worker.fetch(request, env);
    expect(env.ASSETS.fetch).toHaveBeenCalledWith(request);
    expect(await res.text()).toBe("asset");
  });
});

describe("static files", () => {
  it.each(["/manifest.webmanifest", "/og-image.png", "/favicon.svg"])("%s is delegated to ASSETS", async (path) => {
    const env = fakeEnv();
    const res = await worker.fetch(new Request(BASE + path), env);
    expect(res.status).toBe(200);
    expect(env.ASSETS.fetch).toHaveBeenCalledTimes(1);
  });
});

describe("SPA fallback", () => {
  function spaEnv() {
    // Like Cloudflare assets: /index.html redirects (307) to /, which serves the index
    return { ASSETS: { fetch: vi.fn(async (req) => {
      const { pathname } = new URL(req.url);
      if (pathname === "/index.html") return new Response(null, { status: 307, headers: { location: "/" } });
      return new Response(pathname === "/" ? "INDEX" : "asset");
    }) } };
  }
  it.each(["/", "/bands/cualquier-banda", "/bands/x/", "/styles/y"])("%s serves index.html (404 for unknown slugs, no soft 404)", async (path) => {
    const env = spaEnv();
    const res = await handle(new Request(`${BASE}${path}`), env, { now: NOW, repository });
    expect(res.status).toBe(path === "/" ? 200 : 404);
    expect(await res.text()).toBe("INDEX");
    expect(new URL(env.ASSETS.fetch.mock.calls[0][0].url).pathname).toBe("/");
  });
  it("does not rewrite POST requests", async () => {
    const env = spaEnv();
    await handle(new Request(`${BASE}/bands/x`, { method: "POST" }), env, { now: NOW, repository });
    expect(env.ASSETS.fetch.mock.calls[0][0].url).toBe(`${BASE}/bands/x`);
  });
  it("unknown /api keeps giving a JSON 404", async () => {
    const res = await handle(new Request(`${BASE}/api/desconocido`), spaEnv(), { now: NOW, repository });
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toBe(JSON_TYPE);
  });
});
