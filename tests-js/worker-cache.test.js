// Versioned edge cache: ETag, 304 and Cache-Control on /api/* 200 responses.
import { describe, expect, it, vi } from "vitest";
import { etagOf, handle, matchesEtag } from "../worker/index.js";
import {
  CACHE_CONTROL, concertsCacheControl, secondsToMadridMidnight, storedCacheControl,
} from "../worker/cache-control.js";
import { createRepository } from "../worker/repository.js";

const BASE = "https://bolometro.example";
const NOW = new Date("2026-12-02T10:00:00Z");
const styles = [{ slug: "rock", parent: null }, { slug: "punk", parent: "rock" }];
const c = (date, city) => ({
  date, time: null, city, venue: "V", ticket_url: "https://t.org", source: "https://s.org", checked_on: "2026-12-01",
});
const mk = (extra = []) => ({
  styles,
  bands: [
    { slug: "a", name: "A", styles: { primary: "punk" }, updated_on: "2026-12-01", sources: [], concerts: [c("2026-12-05", "Sevilla"), ...extra] },
    { slug: "b", name: "B", styles: { primary: "rock" }, updated_on: "2026-12-01", sources: [], concerts: [c("2026-12-10", "Madrid")] },
  ],
});
const repository = createRepository(mk());
const get = (path, init = {}, { now = NOW, repo = repository } = {}) =>
  handle(new Request(BASE + path, init), { ASSETS: { fetch: vi.fn() } }, { now, repository: repo });
const etag = async (path, opts) => (await get(path, {}, opts)).headers.get("etag");

const PATHS = ["/api/concerts", "/api/bands", "/api/bands/a", "/api/bands/a/related", "/api/styles"];

describe("ETag and Cache-Control on 200", () => {
  it.each(PATHS)("%s carries etag and cache-control", async (path) => {
    const res = await get(path);
    expect(res.status).toBe(200);
    expect(res.headers.get("etag")).toMatch(/^"[0-9a-f]{16}"$/);
    expect(res.headers.get("cache-control")).toBe(path === "/api/concerts" ? concertsCacheControl(NOW) : CACHE_CONTROL);
    expect(CACHE_CONTROL).toBe("public, max-age=60, s-maxage=600, stale-while-revalidate=86400");
  });

  it("is deterministic", async () => {
    expect(await etag("/api/concerts")).toBe(await etag("/api/concerts"));
  });

  it("changes with the data", async () => {
    const other = createRepository(mk([c("2026-12-20", "Bilbao")]));
    expect(await etag("/api/concerts", { repo: other })).not.toBe(await etag("/api/concerts"));
  });

  it("changes with the Madrid day but not with the hour", async () => {
    const base = await etag("/api/concerts");
    expect(await etag("/api/concerts", { now: new Date("2026-12-06T10:00:00Z") })).not.toBe(base);
    expect(await etag("/api/concerts", { now: new Date("2026-12-02T07:00:00Z") })).toBe(base); // 08:00 Madrid
    expect(await etag("/api/concerts", { now: new Date("2026-12-02T19:00:00Z") })).toBe(base); // 20:00 Madrid
  });

  it("differs per URL", async () => {
    expect(await etag("/api/concerts?band=a")).not.toBe(await etag("/api/concerts?band=b"));
    expect(await etag("/api/bands")).not.toBe(await etag("/api/styles"));
  });
});

describe("conditional requests", () => {
  it("304 when If-None-Match matches", async () => {
    const first = await get("/api/bands");
    const tag = first.headers.get("etag");
    const res = await get("/api/bands", { headers: { "if-none-match": tag } });
    expect(res.status).toBe(304);
    expect(await res.text()).toBe("");
    expect(res.headers.get("etag")).toBe(tag);
    expect(res.headers.get("cache-control")).toBe(CACHE_CONTROL);
  });

  it("200 with body when it does not match", async () => {
    const res = await get("/api/bands", { headers: { "if-none-match": '"otro"' } });
    expect(res.status).toBe(200);
    expect((await res.json()).bands).toHaveLength(2);
  });

  it.each([(t) => `W/${t}`, (t) => `"x", ${t}`, () => "*"])("variant %#", async (fmt) => {
    const tag = await etag("/api/styles");
    const res = await get("/api/styles", { headers: { "if-none-match": fmt(tag) } });
    expect(res.status).toBe(304);
  });

  it("HEAD: 200 without body and 304 with matching tag", async () => {
    const res = await get("/api/bands", { method: "HEAD" });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("");
    const tag = res.headers.get("etag");
    expect(tag).toMatch(/^"[0-9a-f]{16}"$/);
    expect((await get("/api/bands", { method: "HEAD", headers: { "if-none-match": tag } })).status).toBe(304);
  });
});

describe("errors are not cached", () => {
  it.each([
    ["/api/bands/desconocido", {}, 404],
    ["/api/nada", {}, 404],
    ["/api/concerts?from=xx", {}, 400],
    ["/api/bands", { method: "POST" }, 405],
  ])("%s", async (path, init, status) => {
    const res = await get(path, { ...init, headers: { "if-none-match": "*" } });
    expect(res.status).toBe(status);
    expect(res.headers.get("etag")).toBeNull();
    expect(res.headers.get("cache-control")).toBeNull();
  });
});

describe("helpers", () => {
  it("etagOf is stable and 16 hex", async () => {
    expect(await etagOf("x")).toBe(await etagOf("x"));
    expect(await etagOf("x")).toMatch(/^"[0-9a-f]{16}"$/);
    expect(await etagOf("x")).not.toBe(await etagOf("y"));
  });
  it("matchesEtag handles odd input", () => {
    expect(matchesEtag(null, '"a"')).toBe(false);
    expect(matchesEtag("", '"a"')).toBe(false);
    expect(matchesEtag("garbage", '"a"')).toBe(false);
    expect(matchesEtag(' W/"a" , "b"', '"a"')).toBe(true);
    expect(matchesEtag("*", '"a"')).toBe(true);
  });
});

describe("TTL until Madrid midnight", () => {
  it.each([
    ["2026-12-02T10:00:00Z", 46800],
    ["2026-12-02T22:59:00Z", 60],
    ["2026-12-02T22:59:59.500Z", 1],
    ["2026-10-24T22:00:00Z", 90000], // 25 h day
    ["2026-10-25T00:00:00Z", 82800],
    ["2026-03-28T23:00:00Z", 82800], // 23 h day
  ])("%s => %i s", (iso, seconds) => {
    expect(secondsToMadridMidnight(new Date(iso))).toBe(seconds);
  });

  it("builds both Cache-Control values, capped at one day", () => {
    const near = new Date("2026-12-02T22:59:00Z");
    expect(concertsCacheControl(near)).toBe("public, max-age=60, s-maxage=60, stale-while-revalidate=300");
    expect(storedCacheControl(near)).toBe("public, s-maxage=60");
    const long = new Date("2026-10-24T22:00:00Z");
    expect(concertsCacheControl(long)).toBe("public, max-age=300, s-maxage=86400, stale-while-revalidate=300");
    expect(storedCacheControl(long)).toBe("public, s-maxage=86400");
  });
});

const fakeCache = () => {
  const store = new Map();
  return {
    store,
    match: vi.fn(async (req) => store.get(req.url)?.clone()),
    put: vi.fn(async (req, res) => void store.set(req.url, res.clone())),
  };
};
const call = (cache, path = "/api/concerts", init = {}, { now = NOW, repo = repository, version } = {}) =>
  handle(
    new Request(BASE + path, init),
    { ASSETS: { fetch: vi.fn() }, ...(version && { CF_VERSION_METADATA: { id: version } }) },
    { now, repository: repo, cache },
  );

describe("edge cache of /api/concerts", () => {
  it("the key changes with day, data and deployment", async () => {
    const cache = fakeCache();
    await call(cache);
    await call(cache, "/api/concerts", {}, { now: new Date("2026-12-03T10:00:00Z") });
    await call(cache, "/api/concerts", {}, { repo: createRepository(mk([c("2026-12-20", "Bilbao")])) });
    await call(cache, "/api/concerts", {}, { version: "v2" });
    expect(cache.store.size).toBe(4);
  });

  it("every known parameter counts, empty differs from absent", async () => {
    const cache = fakeCache();
    const queries = ["", "?band=a", "?bandIds=", "?bandIds=a,b", "?bandIds=b,a", "?style=rock", "?city=Madrid",
      "?from=2026-12-06", "?to=2026-12-06", "?festivals=only", "?band="];
    for (const q of queries) await call(cache, `/api/concerts${q}`);
    expect(cache.store.size).toBe(queries.length);
  });

  it("ignores parameter order, unknown parameters and repeated values", async () => {
    const cache = fakeCache();
    await call(cache, "/api/concerts?band=a&city=Sevilla");
    await call(cache, "/api/concerts?utm=1&city=Sevilla&band=a&band=b");
    expect(cache.store.size).toBe(1);
    expect(cache.put).toHaveBeenCalledTimes(1);
  });

  it("serves a hit as 200, 304 and HEAD with rebuilt headers", async () => {
    const cache = fakeCache();
    const first = await call(cache);
    const body = await first.text();
    const tag = first.headers.get("etag");
    const later = new Date("2026-12-02T22:59:00Z");

    const hit = await call(cache, "/api/concerts", {}, { now: later });
    expect(hit.status).toBe(200);
    expect(await hit.text()).toBe(body);
    expect(hit.headers.get("etag")).toBe(tag);
    expect(hit.headers.get("content-type")).toContain("application/json");
    expect(hit.headers.get("x-content-type-options")).toBe("nosniff");
    expect(hit.headers.get("cache-control")).toBe(concertsCacheControl(later));

    const notModified = await call(cache, "/api/concerts", { headers: { "if-none-match": tag } });
    expect(notModified.status).toBe(304);
    const head = await call(cache, "/api/concerts", { method: "HEAD" });
    expect(head.status).toBe(200);
    expect(await head.text()).toBe("");
    expect(cache.put).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["HEAD", { method: "HEAD" }, 200],
    ["If-None-Match", { headers: { "if-none-match": "*" } }, 304],
  ])("a miss through %s stores the full body", async (_, init, status) => {
    const cache = fakeCache();
    const res = await call(cache, "/api/concerts", init);
    expect(res.status).toBe(status);
    const [stored] = cache.store.values();
    expect(stored.status).toBe(200);
    expect(stored.headers.get("cache-control")).toBe(storedCacheControl(NOW));
    expect((await stored.json()).concerts).toHaveLength(2);
  });

  it("still answers when the cache fails or the copy has no etag", async () => {
    const boom = async () => { throw new Error("boom"); };
    expect((await call({ match: boom, put: vi.fn() })).status).toBe(200);
    expect((await call({ match: async () => undefined, put: boom })).status).toBe(200);
    const put = vi.fn();
    const res = await call({ match: async () => new Response("stale"), put });
    expect((await res.json()).concerts).toHaveLength(2);
    expect(put).toHaveBeenCalledTimes(1);
  });

  it("does not store 400 nor 405", async () => {
    const cache = fakeCache();
    expect((await call(cache, "/api/concerts?from=xx")).status).toBe(400);
    expect((await call(cache, "/api/concerts", { method: "POST" })).status).toBe(405);
    expect(cache.put).not.toHaveBeenCalled();
  });

  it("skips the cache with a repository without dataVersion", async () => {
    const cache = fakeCache();
    const { dataVersion, ...repo } = repository;
    expect(dataVersion).toBeTypeOf("function");
    expect((await call(cache, "/api/concerts", {}, { repo })).status).toBe(200);
    expect(cache.match).not.toHaveBeenCalled();
    expect(cache.put).not.toHaveBeenCalled();
  });

  it("drops yesterday's concert at Madrid midnight", async () => {
    const cache = fakeCache();
    const repo = createRepository(mk([c("2026-12-02", "Bilbao")]));
    const cities = async (iso) =>
      (await (await call(cache, "/api/concerts", {}, { now: new Date(iso), repo })).json()).concerts.map((x) => x.city);
    expect(await cities("2026-12-02T22:59:00Z")).toContain("Bilbao");
    expect(await cities("2026-12-02T23:00:00Z")).not.toContain("Bilbao");
  });
});

describe("dataVersion", () => {
  it("is stable and changes with bands, styles, coords or festivals", async () => {
    const base = { ...mk(), coords: { cities: [] }, festivals: [] };
    const version = (extra = {}) => createRepository({ ...base, ...extra }).dataVersion();
    const first = await version();
    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(await version()).toBe(first);
    for (const extra of [
      { bands: mk([c("2026-12-20", "Bilbao")]).bands },
      { styles: [...styles, { slug: "jazz", parent: null }] },
      { coords: { cities: [{ city: "Madrid", lat: 40.4, lon: -3.7 }] } },
      { festivals: [{ slug: "f" }] },
    ]) expect(await version(extra)).not.toBe(first);
  });
});
