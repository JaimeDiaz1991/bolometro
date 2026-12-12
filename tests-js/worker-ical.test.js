// Worker /ical/* routes (BOLO-77).
import { describe, expect, it, vi } from "vitest";
import { handle } from "../worker/index.js";
import { createRepository } from "../worker/repository.js";

const BASE = "https://bolometro.example";
const NOW = new Date("2026-12-02T10:00:00Z");
const c = (date, city, extra = {}) => ({ date, time: "21:00", city, venue: "V", ticket_url: "https://t.org", source: "https://s.org", checked_on: "2026-12-01", ...extra });
const bands = [
  { slug: "zeta", name: "Zeta", styles: { primary: "jazz" }, sources: [], concerts: [c("2026-12-10", "Malaga"), c("2026-12-12", "Sevilla", { status: "cancelled" })] },
  { slug: "alfa", name: "Alfa", styles: { primary: "jazz" }, sources: [], concerts: [c("2026-12-11", "Madrid")] },
];
const repository = createRepository({ bands, styles: [{ slug: "jazz", parent: null }] });
const get = (path, init) => handle(new Request(BASE + path, init), { ASSETS: { fetch: vi.fn() } }, { now: NOW, repository });

describe("/ical/bands/:slug.ics", () => {
  it("200 with calendar headers, ETag and cache", async () => {
    const res = await get("/ical/bands/zeta.ics");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/calendar; charset=utf-8");
    expect(res.headers.get("content-disposition")).toContain("zeta.ics");
    expect(res.headers.get("cache-control")).toContain("s-maxage=3600");
    const text = await res.text();
    expect(text).toContain("STATUS:CANCELLED");
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    const again = await get("/ical/bands/zeta.ics", { headers: { "if-none-match": res.headers.get("etag") } });
    expect(again.status).toBe(304);
  });
  it("HEAD sin cuerpo, POST 405", async () => {
    const head = await get("/ical/bands/zeta.ics", { method: "HEAD" });
    expect(head.status).toBe(200);
    expect(await head.text()).toBe("");
    const post = await get("/ical/bands/zeta.ics", { method: "POST" });
    expect(post.status).toBe(405);
    expect(post.headers.get("allow")).toBe("GET, HEAD");
  });
  it("uncached 404 for unknown or invalid slug", async () => {
    for (const p of ["/ical/bands/nadie.ics", "/ical/bands/zeta", "/ical/bands/%E0%A4.ics", "/ical/otra"]) {
      const res = await get(p);
      expect(res.status).toBe(404);
      expect(res.headers.get("cache-control") ?? "").not.toContain("s-maxage");
    }
  });
});

describe("/ical/favorites.ics", () => {
  it("mezcla de conocidos y desconocidos", async () => {
    const res = await get("/ical/favorites.ics?g=zeta,nadie,alfa");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/^text\/calendar/);
    expect((await res.text()).match(/BEGIN:VEVENT/g)).toHaveLength(3);
  });
  it("404 si ninguno existe", async () => {
    expect((await get("/ical/favorites.ics?g=nadie")).status).toBe(404);
  });
  it("400 for empty, missing, invalid or more than 100", async () => {
    const many = Array.from({ length: 101 }, (_, i) => `b${i}`).join(",");
    for (const q of ["", "?g=", "?g=A%20B!", `?g=${many}`]) {
      const res = await get(`/ical/favorites.ics${q}`);
      expect(res.status).toBe(400);
      expect(res.headers.get("cache-control") ?? "").not.toContain("s-maxage");
    }
  });
});

describe("robots y /en", () => {
  it("robots.txt bloquea /ical/", async () => {
    expect(await (await get("/robots.txt")).text()).toContain("Disallow: /ical/");
  });
  it("/en/ical no existe como feed", async () => {
    const assets = { fetch: vi.fn(async () => new Response("x", { status: 404 })) };
    const res = await handle(new Request(`${BASE}/en/ical/bands/zeta.ics`), { ASSETS: assets }, { now: NOW, repository });
    expect(res.headers.get("content-type") ?? "").not.toMatch(/calendar/);
  });
});

describe("/ical/entradas.ics (BOLO-186)", () => {
  const sale = { on_sale_at: "2026-12-20T10:00", source: "https://s.org", checked_on: "2026-12-01" };
  const salesBands = [
    { slug: "zeta", name: "Zeta", styles: { primary: "jazz" }, sources: [], concerts: [c("2027-01-10", "Malaga", { sale, ticket_url: null, ticket_note: "not_on_sale_yet" })] },
    { slug: "alfa", name: "Alfa", styles: { primary: "jazz" }, sources: [], concerts: [c("2027-01-11", "Madrid", { sale, ticket_url: null, ticket_note: "not_on_sale_yet" })] },
  ];
  const repo = createRepository({ bands: salesBands, styles: [{ slug: "jazz", parent: null }] });
  const sget = (path, init) => handle(new Request(BASE + path, init), { ASSETS: { fetch: vi.fn() } }, { now: NOW, repository: repo });
  it("200, headers, ETag and 304", async () => {
    const res = await sget("/ical/entradas.ics");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/calendar; charset=utf-8");
    expect(res.headers.get("cache-control")).toContain("s-maxage=3600");
    const text = await res.text();
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(text).toContain("SUMMARY:Entradas: Zeta\\, Malaga (venta general)");
    const again = await sget("/ical/entradas.ics", { headers: { "if-none-match": res.headers.get("etag") } });
    expect(again.status).toBe(304);
  });
  it("filters by city and by g", async () => {
    expect(((await (await sget("/ical/entradas.ics?city=Madrid")).text()).match(/BEGIN:VEVENT/g) ?? [])).toHaveLength(1);
    expect(((await (await sget("/ical/entradas.ics?g=zeta")).text()).match(/BEGIN:VEVENT/g) ?? [])).toHaveLength(1);
  });
  it("invalid g is 400; HEAD has no body; POST is 405", async () => {
    expect((await sget("/ical/entradas.ics?g=A%20B!")).status).toBe(400);
    const head = await sget("/ical/entradas.ics", { method: "HEAD" });
    expect(head.status).toBe(200);
    expect(await head.text()).toBe("");
    expect((await sget("/ical/entradas.ics", { method: "POST" })).status).toBe(405);
  });
  it("without sale data: valid empty calendar", async () => {
    const text = await (await get("/ical/entradas.ics")).text();
    expect(text).toContain("END:VCALENDAR");
    expect(text).not.toContain("BEGIN:VEVENT");
  });
});
