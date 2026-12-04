// bandIds on /api/concerts and ids on /api/bands (slug lists sent by the browser).
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { handle } from "../worker/index.js";
import { createRepository } from "../worker/repository.js";

const BASE = "https://bolometro.example";
const NOW = new Date("2026-12-02T10:00:00Z");
const styles = [{ slug: "rock", parent: null }, { slug: "punk", parent: "rock" }, { slug: "jazz", parent: null }];
const c = (date, city, extra = {}) => ({
  date, time: null, city, venue: "V", ticket_url: "https://t.org", source: "https://s.org", checked_on: "2026-12-01", ...extra,
});
const bands = [
  { slug: "zeta", name: "Zeta", styles: { primary: "punk" }, updated_on: "2026-12-01", sources: ["https://z.org"],
    concerts: [c("2026-12-01", "Pasado"), c("2026-12-10", "Malaga"), c("2026-12-05", "Sevilla", { ticket_url: "http://x", price: { min: 10, source: "https://p.org", checked_on: "2026-12-01" } })] },
  { slug: "alfa", name: "Alfa", styles: { primary: "jazz" }, updated_on: "2026-12-01", sources: [],
    concerts: [c("2026-12-10", "Malaga"), c("2026-12-12", "Madrid")] },
  { slug: "old", name: "Old", styles: { primary: "jazz" }, sources: [], concerts: [c("2026-01-01", "X")] },
];
const repository = createRepository({ bands, styles });
const get = (path, init) =>
  handle(new Request(BASE + path, init), { ASSETS: { fetch: vi.fn() } }, { now: NOW, repository });
const body = async (path) => (await get(path)).json();

describe("/api/concerts?bandIds=", () => {
  it("empty list gives no concerts", async () => {
    const res = await get("/api/concerts?bandIds=");
    expect(res.status).toBe(200);
    expect((await res.json()).concerts).toEqual([]);
  });
  it("only the requested bands", async () => {
    const b = await body("/api/concerts?bandIds=zeta");
    expect(b.concerts.every((x) => x.band.slug === "zeta")).toBe(true);
    expect(b.notFound).toEqual([]);
    expect(b.artist).toBe("Zeta");
    const two = await body("/api/concerts?bandIds=zeta,alfa");
    expect(two.concerts).toHaveLength(4);
    expect(two.artist).toBeNull();
  });
  it("notFound: all unknown and mixed", async () => {
    const all = await get("/api/concerts?bandIds=x,y");
    expect(all.status).toBe(200);
    const a = await all.json();
    expect(a.concerts).toEqual([]);
    expect(a.notFound).toEqual(["x", "y"]);
    expect((await body("/api/concerts?bandIds=alfa,x")).notFound).toEqual(["x"]);
  });
  it("combines with city, from, to, style and band", async () => {
    expect((await body("/api/concerts?bandIds=zeta,alfa&city=malaga")).concerts).toHaveLength(2);
    expect((await body("/api/concerts?bandIds=zeta,alfa&from=2026-12-11")).concerts).toHaveLength(1);
    expect((await body("/api/concerts?bandIds=zeta,alfa&to=2026-12-05")).concerts).toHaveLength(1);
    expect((await body("/api/concerts?bandIds=zeta,alfa&style=rock")).concerts.every((x) => x.band.slug === "zeta")).toBe(true);
    expect((await body("/api/concerts?bandIds=zeta,alfa&band=alfa")).concerts.every((x) => x.band.slug === "alfa")).toBe(true);
    expect((await body("/api/concerts?bandIds=zeta&band=alfa")).concerts).toEqual([]);
  });
  it("limits and formats", async () => {
    const list = (n) => Array.from({ length: n }, (_, i) => `b${i}`).join(",");
    expect((await get(`/api/concerts?bandIds=${list(100)}`)).status).toBe(200);
    const bad = await get(`/api/concerts?bandIds=${list(101)}`);
    expect(bad.status).toBe(400);
    expect(bad.headers.get("cache-control")).toBeNull();
    expect((await get("/api/concerts?bandIds=a%20b")).status).toBe(400);
    expect((await get("/api/concerts?bandIds=zeta&from=nope")).status).toBe(400);
  });
  it("etag, 304, cache and HEAD", async () => {
    const res = await get("/api/concerts?bandIds=zeta");
    expect(res.headers.get("cache-control")).toContain("s-maxage");
    const again = await get("/api/concerts?bandIds=zeta", { headers: { "if-none-match": res.headers.get("etag") } });
    expect(again.status).toBe(304);
    const head = await get("/api/concerts?bandIds=zeta", { method: "HEAD" });
    expect(head.status).toBe(200);
    expect(await head.text()).toBe("");
  });
});

describe("/api/bands?ids=", () => {
  it("empty list gives no bands", async () => {
    const res = await get("/api/bands?ids=");
    expect(res.status).toBe(200);
    expect((await res.json()).bands).toEqual([]);
  });
  it("keeps the order of the ids and adds nextConcert", async () => {
    const b = await body("/api/bands?ids=zeta,alfa,nope");
    expect(b.bands.map((x) => x.slug)).toEqual(["zeta", "alfa"]);
    expect(b.notFound).toEqual(["nope"]);
    expect(b.bands[0].nextConcert).toEqual({
      date: "2026-12-05", date_end: null, date_confirmed: true, time: null, city: "Sevilla", venue: "V", ticket_url: null,
      price: { min: 10, max: null, currency: "EUR", fees_included: null, door_min: null, fees: null, source: "https://p.org", checked_on: "2026-12-01" },
    });
    expect(b.bands[1].nextConcert.city).toBe("Malaga");
    expect(b.bands[1].nextConcert.ticket_url).toBe("https://t.org");
    expect(b.bands[1].nextConcert.price).toBeNull();
  });
  it("nextConcert is null without upcoming concerts", async () => {
    expect((await body("/api/bands?ids=old")).bands[0].nextConcert).toBeNull();
  });
  it("invalid ids give 400; 304 with etag", async () => {
    expect((await get("/api/bands?ids=../x")).status).toBe(400);
    const res = await get("/api/bands?ids=zeta");
    const again = await get("/api/bands?ids=zeta", { headers: { "if-none-match": res.headers.get("etag") } });
    expect(again.status).toBe(304);
  });
  it("without ids it is unchanged", async () => {
    const b = await body("/api/bands");
    expect(Object.keys(b)).toEqual(["bands"]);
    expect(b.bands.map((x) => x.slug)).toEqual(["Alfa", "Old", "Zeta"].map((n) => n.toLowerCase()));
    expect(b.bands[0]).toEqual({ slug: "alfa", name: "Alfa", styles: { primary: "jazz" } });
  });
});

describe("docs/openapi.yaml", () => {
  const text = readFileSync("docs/openapi.yaml", "utf8");
  it("declares the paths and the new parameters", () => {
    expect(text).toMatch(/^openapi: 3\.1/m);
    for (const p of ["/api/concerts:", "/api/bands:", "/api/bands/{slug}:", "/api/bands/{slug}/related:", "/api/styles:"]) {
      expect(text).toContain(`  ${p}`);
    }
    expect(text).toMatch(/name: bandIds/);
    expect(text).toMatch(/name: ids/);
    expect(text).toContain("notFound");
    expect(text).toContain("ETag");
  });
});
