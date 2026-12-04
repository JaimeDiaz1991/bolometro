// Versioned edge cache: ETag, 304 and Cache-Control on /api/* 200 responses.
import { describe, expect, it, vi } from "vitest";
import { etagOf, handle, matchesEtag } from "../worker/index.js";
import { CACHE_CONTROL } from "../worker/cache-control.js";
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
    expect(res.headers.get("cache-control")).toBe(CACHE_CONTROL);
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
