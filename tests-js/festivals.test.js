// Festivals (BOLO-80): validator, repository, API, route and agenda filter.
import { describe, expect, it, vi } from "vitest";
import { handle } from "../worker/index.js";
import { createRepository } from "../worker/repository.js";
import { checkFestivalRefs, sanitizeFestival, validateFestival } from "../worker/festivals.js";
import { buildSitemap } from "../worker/seo.js";
import { buildIndex, render } from "../scripts/build-data-index.mjs";
import { parseRoute } from "../web/src/router.js";
import { filterConcerts, readFilters, writeFilters, hasFestivals } from "../web/src/filters.js";

const SRC = "https://festival.example/";
const fest = (extra = {}) => ({
  slug: "vina-rock", name: "Vina Rock", city: "Villarrobledo", venue: "Recinto", start_date: "2026-12-10", end_date: "2026-12-12",
  website: SRC, pass: { url: SRC + "abono", price: { amount: 100, currency: "EUR" } }, checked_on: "2026-12-01", sources: [SRC], ...extra,
});

describe("validateFestival", () => {
  it("accepts a valid festival", () => expect(validateFestival(fest())).toEqual([]));
  it.each([
    { start_date: "2026-12-13" }, { start_date: "10/12/2026" }, { website: "http://festival.example/" },
    { pass: { url: "http://x.example/" } }, { day_tickets_url: "http://x.example/" }, { slug: "Vina Rock" },
    { name: "" }, { sources: [] }, { sources: ["http://x.example"] },
  ])("rejects %j", (patch) => expect(validateFestival(fest(patch)).length).toBeGreaterThan(0));
  it("sanitizeFestival exposes only safe fields", () => {
    const out = sanitizeFestival(fest({ extra: 1 }));
    expect(out.extra).toBeUndefined();
    expect(out.pass.price).toEqual({ amount: 100, currency: "EUR" });
    expect(sanitizeFestival(fest({ website: "http://x" })).website).toBeNull();
  });
});

const c = (date, extra = {}) => ({ date, time: null, city: "Villarrobledo", venue: "Recinto", source: SRC, checked_on: "2026-12-01", ...extra });
const bands = [
  { slug: "alfa", name: "Alfa", styles: { primary: "rock" }, concerts: [c("2026-12-11", { festival: "vina-rock" }), c("2026-12-20", { festival: null })] },
  { slug: "beta", name: "Beta", styles: { primary: "rock" }, concerts: [c("2026-12-12", { festival: "vina-rock" })] },
];
const repository = createRepository({ bands, styles: [{ slug: "rock", parent: null }], festivals: [fest(), fest({ slug: "otro", start_date: "2027-01-01", end_date: "2027-01-02" })] });

describe("repository", () => {
  it("lists festivals and finds one with its lineup", async () => {
    expect((await repository.listFestivals()).map((f) => f.slug)).toEqual(["vina-rock", "otro"]);
    const f = await repository.getFestival("vina-rock");
    expect(f.lineup.map((x) => x.band.slug)).toEqual(["alfa", "beta"]);
    expect(await repository.getFestival("nope")).toBeNull();
  });
  it("filters concerts by festivals include|exclude|only", async () => {
    const n = async (festivals) => (await repository.listConcerts({ festivals })).length;
    expect(await n(undefined)).toBe(3);
    expect(await n("include")).toBe(3);
    expect(await n("exclude")).toBe(1);
    expect(await n("only")).toBe(2);
  });
});

const NOW = new Date("2026-12-02T10:00:00Z");
const get = (path, init) => handle(new Request("https://b.example" + path, init), { ASSETS: { fetch: vi.fn() } }, { now: NOW, repository });

describe("API", () => {
  it("GET /api/festivals", async () => {
    const res = await get("/api/festivals");
    expect(res.status).toBe(200);
    expect((await res.json()).festivals.map((f) => f.slug)).toEqual(["vina-rock", "otro"]);
  });
  it("GET /api/festivals/:slug with lineup, 404 and 304", async () => {
    const res = await get("/api/festivals/vina-rock");
    const body = await res.json();
    expect(body.lineup.map((x) => x.band.slug)).toEqual(["alfa", "beta"]);
    expect((await get("/api/festivals/nope")).status).toBe(404);
    const again = await get("/api/festivals/vina-rock", { headers: { "if-none-match": res.headers.get("etag") } });
    expect(again.status).toBe(304);
  });
  it("concerts carry festival and ?festivals= filters", async () => {
    const all = await (await get("/api/concerts")).json();
    expect(all.concerts.map((x) => x.festival)).toEqual(["vina-rock", "vina-rock", null]);
    expect((await (await get("/api/concerts?festivals=only")).json()).concerts).toHaveLength(2);
    expect((await (await get("/api/concerts?festivals=exclude")).json()).concerts).toHaveLength(1);
    expect((await get("/api/concerts?festivals=zzz")).status).toBe(400);
  });
});

describe("index", () => {
  it("render exports festivals", () => {
    expect(render({ bands: [], styles: [], coords: null, festivals: [fest()] })).toContain("export const festivals");
    expect(Array.isArray(buildIndex("data").festivals)).toBe(true);
  });
});

describe("front", () => {
  it("parses /festivals/:slug", () => {
    expect(parseRoute("/festivals/vina-rock")).toEqual({ name: "festival", slug: "vina-rock" });
    expect(parseRoute("/en/festivals/vina-rock")).toEqual({ name: "festival", slug: "vina-rock" });
  });
  it("festivals=0 hides festival concerts and round-trips in the URL", () => {
    const list = [{ date: "2026-12-11", city: "A", festival: "x" }, { date: "2026-12-12", city: "A", festival: null }];
    expect(hasFestivals(list)).toBe(true);
    expect(hasFestivals([list[1]])).toBe(false);
    const filters = readFilters("?festivals=0");
    expect(filters.hideFestivals).toBe(true);
    expect(filterConcerts(list, filters)).toHaveLength(1);
    expect(filterConcerts(list, readFilters(""))).toHaveLength(2);
    expect(writeFilters(filters)).toBe("?festivals=0");
  });
});

describe("festival validation extras (BOLO-80 review)", () => {
  it("rejects non-existent dates", () => expect(validateFestival(fest({ end_date: "2026-02-31" }))).toContain("end_date"));
  it.each([{ amount: -1, currency: "EUR" }, { amount: "5", currency: "EUR" }, { amount: 5, currency: "USD" }, { amount: Infinity, currency: "EUR" }])(
    "rejects pass.price %j", (price) => expect(validateFestival(fest({ pass: { url: SRC, price } }))).toContain("pass.price"));
  it("checkFestivalRefs detects unknown festival and out-of-range dates", () => {
    const bands = (festival, date) => [{ slug: "a", concerts: [{ date, festival }] }];
    expect(checkFestivalRefs(bands("vina-rock", "2026-12-11"), [fest()])).toEqual([]);
    expect(checkFestivalRefs(bands("otro", "2026-12-11"), [fest()])[0]).toMatch(/unknown festival/);
    expect(checkFestivalRefs(bands("vina-rock", "2027-01-01"), [fest()])[0]).toMatch(/outside/);
  });
  it("the real data passes the references check", () => {
    expect(() => buildIndex(new URL("../data", import.meta.url).pathname)).not.toThrow();
  });
  it("the sitemap lists festivals", () => {
    const xml = buildSitemap({ bands: [], styles: [], festivals: [fest()] });
    expect(xml).toContain("/festivals/vina-rock</loc>");
  });
});
