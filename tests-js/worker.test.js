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
  sources: ["https://example.org/agenda", "http://insegura.org"],
  concerts: [
    { date: "2026-12-01", time: null, city: "Past", venue: "R", ticket_url: null,
      source: "https://example.org/agenda", checked_on: "2026-12-02" },
    { date: "2026-12-02", time: "21:00", doors: "20:00", city: "Today", venue: "R", ticket_url: "http://x.org",
      source: "https://example.org/agenda", checked_on: "2026-12-02" },
  ],
};

// 23:30 UTC on 1 December = 00:30 on the 2nd in Madrid
const NOW = new Date("2026-12-01T23:30:00Z");

describe("GET /api/concerts", () => {
  it("answers 200 with JSON, headers and only concerts from today (Madrid) on", async () => {
    const env = fakeEnv();
    const res = await handle(new Request(`${BASE}/api/concerts`), env, { now: NOW, data: DATA });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe(JSON_TYPE);
    expect(res.headers.get("cache-control")).toBe("public, max-age=300, s-maxage=84600, stale-while-revalidate=300");
    expect(res.headers.get("etag")).toMatch(/^"[0-9a-f]{32}"$/);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    const body = await res.json();
    expect(body.today).toBe("2026-12-02");
    expect(body.concerts.map((c) => c.city)).toEqual(["Today"]);
    expect(body.concerts[0].ticket_url).toBeNull();
    expect(body.concerts[0].doors).toBe("20:00");
    expect(body.sources).toEqual(["https://example.org/agenda"]);
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it("contract: exact keys of the response and of each concert", async () => {
    const res = await handle(new Request(`${BASE}/api/concerts`), fakeEnv(), { now: NOW, data: DATA });
    const body = await res.json();
    expect(Object.keys(body).sort()).toEqual(["artist", "concerts", "sources", "today", "updated_on"]);
    for (const c of body.concerts) {
      expect(Object.keys(c).sort()).toEqual(["city", "date", "doors", "source", "ticket_url", "time", "venue"]);
    }
  });

  it("with the real data it answers and every URL is https", async () => {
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

  it("with the real data and a date before all of them, returns all of them", async () => {
    // The day of the first concert at 10:00Z (already that day in Madrid): does not expire when the data changes
    const first = realData.concerts.map((c) => c.date).sort()[0];
    const res = await handle(new Request(`${BASE}/api/concerts`), fakeEnv(),
      { now: new Date(`${first}T10:00:00Z`) });
    const body = await res.json();
    expect(body.concerts).toHaveLength(realData.concerts.length);
  });

  it("ignores the query string", async () => {
    const res = await handle(new Request(`${BASE}/api/concerts?x=1`), fakeEnv(), { now: NOW, data: DATA });
    expect(res.status).toBe(200);
  });
});

// Fake cache with the minimal { match, put } interface, backed by a Map (Node has no `caches`).
function fakeCache() {
  const map = new Map();
  return {
    map,
    match: vi.fn(async (req) => map.get(req.url)?.clone()),
    put: vi.fn(async (req, res) => { map.set(req.url, res); }),
  };
}

const req = (headers = {}, path = "/api/concerts", method = "GET") =>
  new Request(`${BASE}${path}`, { method, headers });

describe("/api/concerts cache", () => {
  it("second GET comes from the cache (one put), same ETag and body; ?x=1 uses the same key", async () => {
    const cache = fakeCache();
    const op = { now: NOW, data: DATA, cache };
    const r1 = await handle(req(), fakeEnv(), op);
    const r2 = await handle(req({}, "/api/concerts?x=1"), fakeEnv(), op);
    expect(cache.put).toHaveBeenCalledTimes(1);
    expect(r2.headers.get("etag")).toBe(r1.headers.get("etag"));
    expect(await r2.text()).toBe(await r1.text());
  });

  it("If-None-Match with the ETag gives 304 without body; another value gives 200", async () => {
    const op = { now: NOW, data: DATA, cache: fakeCache() };
    const r1 = await handle(req(), fakeEnv(), op);
    const etag = r1.headers.get("etag");
    for (const value of [etag, `W/${etag}`, `"zzz", ${etag}`, "*"]) {
      const r304 = await handle(req({ "if-none-match": value }), fakeEnv(), op);
      expect(r304.status).toBe(304);
      expect(await r304.text()).toBe("");
      expect(r304.headers.get("etag")).toBe(etag);
      expect(r304.headers.get("cache-control")).toBe(r1.headers.get("cache-control"));
    }
    expect((await handle(req({ "if-none-match": '"other"' }), fakeEnv(), op)).status).toBe(200);
    expect((await handle(req({ "if-none-match": "" }), fakeEnv(), op)).status).toBe(200);
  });

  it("HEAD gives the same headers as GET without body; with If-None-Match gives 304", async () => {
    const cache = fakeCache();
    const op = { now: NOW, data: DATA, cache };
    const g = await handle(req(), fakeEnv(), op);
    const h = await handle(req({}, "/api/concerts", "HEAD"), fakeEnv(), op);
    expect(h.status).toBe(200);
    expect(await h.text()).toBe("");
    expect(h.headers.get("etag")).toBe(g.headers.get("etag"));
    expect(h.headers.get("cache-control")).toBe(g.headers.get("cache-control"));
    const h304 = await handle(req({ "if-none-match": g.headers.get("etag") }, "/api/concerts", "HEAD"), fakeEnv(), op);
    expect(h304.status).toBe(304);
    expect(cache.put).toHaveBeenCalledTimes(1);
  });

  it("HEAD on a cold cache still stores the full body", async () => {
    const cache = fakeCache();
    await handle(req({}, "/api/concerts", "HEAD"), fakeEnv(), { now: NOW, data: DATA, cache });
    const stored = cache.put.mock.calls[0][1];
    expect((await stored.json()).today).toBe("2026-12-02");
  });

  it("405 and 404 do not touch the cache and carry no etag", async () => {
    const cache = fakeCache();
    const post = await handle(new Request(`${BASE}/api/concerts`, { method: "POST", body: "{}" }), fakeEnv(),
      { now: NOW, data: DATA, cache });
    expect(post.status).toBe(405);
    expect(post.headers.get("etag")).toBeNull();
    const nf = await handle(req({}, "/api/other"), fakeEnv(), { now: NOW, data: DATA, cache });
    expect(nf.status).toBe(404);
    expect(nf.headers.get("etag")).toBeNull();
    expect(cache.match).not.toHaveBeenCalled();
    expect(cache.put).not.toHaveBeenCalled();
  });

  it("when the data change, key and ETag change and the old copy is not reused", async () => {
    const cache = fakeCache();
    const r1 = await handle(req(), fakeEnv(), { now: NOW, data: DATA, cache });
    const data2 = { ...DATA, concerts: [{ ...DATA.concerts[1], city: "Other" }] };
    const r2 = await handle(req(), fakeEnv(), { now: NOW, data: data2, cache });
    expect(cache.put).toHaveBeenCalledTimes(2);
    expect(r2.headers.get("etag")).not.toBe(r1.headers.get("etag"));
    expect((await r2.json()).concerts[0].city).toBe("Other");
  });

  it("Madrid midnight: with a warm cache yesterday's concert and ETag are gone", async () => {
    const cache = fakeCache();
    const before = await handle(req(), fakeEnv(), { now: new Date("2026-12-01T22:30:00Z"), data: DATA, cache });
    const bodyBefore = await before.json();
    expect(bodyBefore.today).toBe("2026-12-01");
    expect(bodyBefore.concerts.map((c) => c.city)).toEqual(["Past", "Today"]);
    expect(before.headers.get("cache-control")).toBe("public, max-age=300, s-maxage=1800, stale-while-revalidate=300");

    const after = await handle(req({ "if-none-match": before.headers.get("etag") }), fakeEnv(),
      { now: NOW, data: DATA, cache });
    expect(after.status).toBe(200);
    const bodyAfter = await after.json();
    expect(bodyAfter.today).toBe("2026-12-02");
    expect(bodyAfter.concerts.map((c) => c.city)).toEqual(["Today"]);
    expect(after.headers.get("etag")).not.toBe(before.headers.get("etag"));
  });

  it("the stored copy carries cache-control with s-maxage up to midnight", async () => {
    const cache = fakeCache();
    await handle(req(), fakeEnv(), { now: new Date("2026-12-01T22:30:00Z"), data: DATA, cache });
    expect(cache.put.mock.calls[0][1].headers.get("cache-control")).toBe("public, s-maxage=1800");
  });

  it("max-age = min(300, s-maxage) when midnight is close; time changes are respected", async () => {
    const cc = async (iso) =>
      (await handle(req(), fakeEnv(), { now: new Date(iso), data: DATA })).headers.get("cache-control");
    expect(await cc("2026-12-01T22:58:00Z")).toBe("public, max-age=120, s-maxage=120, stale-while-revalidate=300");
    expect(await cc("2026-12-01T22:59:50Z")).toBe("public, max-age=10, s-maxage=10, stale-while-revalidate=300");
    expect(await cc("2026-12-01T11:00:00Z")).toBe("public, max-age=300, s-maxage=43200, stale-while-revalidate=300");
    // 23 h day (2026-03-29 in Spain) and 25 h day (2026-10-25)
    expect(await cc("2026-03-28T23:00:00Z")).toBe("public, max-age=300, s-maxage=82800, stale-while-revalidate=300");
    expect(await cc("2026-10-24T22:00:00Z")).toBe("public, max-age=300, s-maxage=86400, stale-while-revalidate=300");
  });

  it("if cache.match throws, answers 200 computing (with and without ctx)", async () => {
    const cache = { match: vi.fn(async () => { throw new Error("boom"); }), put: vi.fn(async () => {}) };
    for (const ctx of [undefined, { waitUntil: vi.fn() }]) {
      const res = await handle(req(), fakeEnv(), { now: NOW, data: DATA, cache, ctx });
      expect(res.status).toBe(200);
      expect((await res.json()).today).toBe("2026-12-02");
    }
  });

  it("if cache.put throws (sync or async), answers 200 (with and without ctx)", async () => {
    const puts = [async () => { throw new Error("boom"); }, () => { throw new Error("boom"); }];
    for (const put of puts) {
      for (const ctx of [undefined, { waitUntil: vi.fn((p) => p) }]) {
        const cache = { match: vi.fn(async () => undefined), put: vi.fn(put) };
        const res = await handle(req(), fakeEnv(), { now: NOW, data: DATA, cache, ctx });
        expect(res.status).toBe(200);
        if (ctx) await ctx.waitUntil.mock.results[0].value;
      }
    }
  });

  it("a cached copy without etag is a cache failure: recomputes with 200", async () => {
    const cache = { match: vi.fn(async () => new Response("{}", { status: 200 })), put: vi.fn(async () => {}) };
    const res = await handle(req({ "if-none-match": '"x"' }), fakeEnv(), { now: NOW, data: DATA, cache });
    expect(res.status).toBe(200);
    expect(res.headers.get("etag")).toMatch(/^"[0-9a-f]{32}"$/);
    expect((await res.json()).today).toBe("2026-12-02");
  });

  it("without a cache it answers 200; with ctx it uses waitUntil for the put", async () => {
    const none = await handle(req(), fakeEnv(), { now: NOW, data: DATA, cache: undefined });
    expect(none.status).toBe(200);
    const cache = fakeCache();
    const ctx = { waitUntil: vi.fn() };
    await handle(req(), fakeEnv(), { now: NOW, data: DATA, cache, ctx });
    expect(ctx.waitUntil).toHaveBeenCalledTimes(1);
  });
});

describe("other methods and API routes", () => {
  it("HEAD answers 200 with no body and the same headers", async () => {
    const res = await handle(new Request(`${BASE}/api/concerts`, { method: "HEAD" }), fakeEnv(),
      { now: NOW, data: DATA });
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
    const res = await handle(new Request(`${BASE}/api/conciertos`), env, { now: NOW, data: DATA });
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toBe(JSON_TYPE);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await res.json()).toEqual({ error: "Not found" });
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it.each(["/api/concerts/", "/api/concerts/x"])("%s (trailing slash or subpath) answers a JSON 404 without ASSETS",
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
  it.each(["/", "/assets/x.js", "/apifake"])("%s delegates to env.ASSETS.fetch", async (path) => {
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
