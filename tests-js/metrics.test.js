// POST /api/events, GET /api/metrics and the pure aggregation.
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { handle } from "../worker/index.js";
import { applyEvent, buildCoverage, buildReport, emptyCounters, MetricsDO } from "../worker/metrics.js";
import { createRepository } from "../worker/repository.js";

const BASE = "https://bolometro.example";
const NOW = new Date("2026-12-02T10:00:00Z");
const repository = createRepository({
  bands: [
    { slug: "alfa", name: "Alfa", styles: { primary: "jazz" }, sources: [], concerts: [] },
    { slug: "zeta", name: "Zeta", styles: { primary: "jazz" }, sources: [], concerts: [] },
  ],
  styles: [{ slug: "jazz", parent: null }],
});

function memoryStore() {
  let counters = emptyCounters();
  return { record: vi.fn(async (e) => { counters = applyEvent(counters, e); }), counters: async () => counters };
}
const send = (store, body, init = {}) =>
  handle(new Request(BASE + "/api/events", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), ...init }),
    { ASSETS: { fetch: vi.fn() } }, { now: NOW, repository, metrics: store });
const getMetrics = (store, headers = {}) =>
  handle(new Request(BASE + "/api/metrics", { headers }), { ASSETS: { fetch: vi.fn() } }, { now: NOW, repository, metrics: store });
const visit = (count, returning) => ({ name: "visit", favorites_count: count, returning });

describe("POST /api/events", () => {
  it.each([
    { name: "favorite_added", band_id: "alfa", source: "band" },
    { name: "favorite_removed", band_id: "alfa", source: "concert" },
    { name: "favorite_undo", band_id: "alfa", source: "directory", undo_of: "add" },
    { name: "favorites_filter_toggled" },
    { name: "favorites_page_viewed" },
    { name: "ticket_click_from_favorites" },
    visit(3, true),
  ])("accepts %j with 204, no-store and no cookies", async (event) => {
    const store = memoryStore();
    const res = await send(store, event);
    expect(res.status).toBe(204);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(store.record).toHaveBeenCalledOnce();
  });

  it.each([
    ["unknown name", { name: "hack" }],
    ["unknown band", { name: "favorite_added", band_id: "nope" }],
    ["missing band_id", { name: "favorite_added" }],
    ["band_id on a visit", { ...visit(1, false), band_id: "alfa" }],
    ["bad source", { name: "favorites_page_viewed", source: "x" }],
    ["unknown property", { name: "favorites_page_viewed", ip: "1.1.1.1" }],
    ["count out of range on a non-visit", { name: "favorites_page_viewed", favorites_count: 201 }],
    ["count out of range", visit(201, false)],
    ["count not integer", visit(1.5, false)],
    ["negative count", visit(-1, false)],
    ["missing returning", { name: "visit", favorites_count: 0 }],
    ["undo without undo_of", { name: "favorite_undo", band_id: "alfa" }],
    ["array", []],
    ["null", null],
  ])("400 for %s", async (_, event) => {
    const store = memoryStore();
    const res = await send(store, event);
    expect(res.status).toBe(400);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(store.record).not.toHaveBeenCalled();
  });

  it("accepts favorites_count on every event and 403 for cross-site requests", async () => {
    const store = memoryStore();
    for (const e of [{ name: "favorite_added", band_id: "alfa", favorites_count: 3 }, { name: "favorites_filter_toggled", favorites_count: 0 },
      { name: "ticket_click_from_favorites", favorites_count: 200 }]) expect((await send(store, e)).status).toBe(204);
    const res = await send(store, { name: "favorites_page_viewed" }, { headers: { "sec-fetch-site": "cross-site" } });
    expect(res.status).toBe(403);
    expect((await send(store, { name: "favorites_page_viewed" }, { headers: { "sec-fetch-site": "same-origin" } })).status).toBe(204);
  });

  it("400 for broken JSON and 413 for a body over 1 KB", async () => {
    const store = memoryStore();
    expect((await send(store, "{nope")).status).toBe(400);
    expect((await send(store, JSON.stringify({ name: "visit", pad: "x".repeat(2000) }))).status).toBe(413);
    expect(store.record).not.toHaveBeenCalled();
  });

  it("405 for GET and 503 without a store", async () => {
    const res = await handle(new Request(BASE + "/api/events"), {}, { now: NOW, repository, metrics: memoryStore() });
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("POST");
    expect((await send(null, { name: "favorites_page_viewed" })).status).toBe(503);
  });
});

describe("aggregation", () => {
  const apply = (events) => events.reduce(applyEvent, emptyCounters());

  it("zero visits: no division by zero", async () => {
    const report = await buildReport(emptyCounters(), async () => "x");
    expect(report.visits).toBe(0);
    expect(Object.values(report.indicators)).toEqual([null, null, null, null, null]);
    expect(report.topBands).toEqual([]);
  });

  it("computes rates over visits", async () => {
    const report = await buildReport(apply([
      visit(0, false), visit(0, true), visit(2, true), visit(4, false),
      { name: "favorites_filter_toggled" }, { name: "ticket_click_from_favorites" }, { name: "favorites_page_viewed" },
    ]), async () => "x");
    expect(report.indicators.visitsWithFavoritesRate).toBe(0.5);
    expect(report.indicators.averageFavorites).toBe(1.5);
    expect(report.indicators.returnRateWithFavorites).toBe(0.5);
    expect(report.indicators.returnRateWithoutFavorites).toBe(0.5);
    expect(report.indicators.filterUsageRate).toBe(0.25);
    expect(report.counts).toMatchObject({ filterToggled: 1, ticketClicksFromFavorites: 1, favoritesPageViews: 1 });
  });

  it("top bands: added minus removed, never negative, undo counted, unknown names dropped", async () => {
    const report = await buildReport(apply([
      { name: "favorite_added", band_id: "alfa" }, { name: "favorite_added", band_id: "alfa" },
      { name: "favorite_added", band_id: "zeta" }, { name: "favorite_removed", band_id: "zeta" },
      { name: "favorite_removed", band_id: "zeta" },
      { name: "favorite_undo", band_id: "alfa", undo_of: "add" },
      { name: "favorite_added", band_id: "ghost" },
    ]), async (slug) => ({ alfa: "Alfa", zeta: "Zeta" })[slug] ?? null);
    expect(report.topBands).toEqual([{ slug: "alfa", name: "Alfa", count: 1 }]);
  });

  it("applyEvent does not mutate its input", () => {
    const before = emptyCounters();
    applyEvent(before, { name: "favorite_added", band_id: "alfa" });
    expect(before).toEqual(emptyCounters());
  });
});

describe("GET /api/metrics", () => {
  it("returns the report with ETag and 304", async () => {
    const store = memoryStore();
    await send(store, visit(1, false));
    const res = await getMetrics(store);
    expect(res.status).toBe(200);
    expect((await res.json()).visits).toBe(1);
    const etag = res.headers.get("etag");
    expect(etag).toBeTruthy();
    expect(res.headers.get("cache-control")).toMatch(/max-age=\d+/);
    expect((await getMetrics(store, { "if-none-match": etag })).status).toBe(304);
  });
  it("without a store it still serves dataCoverage (zero visits), not a 503", async () => {
    const res = await getMetrics(null);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.visits).toBe(0);
    expect(body.dataCoverage.total).toBe(0);
  });
  it("includes dataCoverage computed from the repository", async () => {
    const repo = createRepository({
      bands: [{ slug: "alfa", name: "Alfa", styles: { primary: "jazz" }, sources: [], concerts: [
        { date: "2027-03-13", time: "21:00", city: "X", venue: "V", ticket_url: "https://t.example/x" },
        { date: "2026-01-01", time: "21:00", city: "X", venue: "V" }] }],
      styles: [{ slug: "jazz", parent: null }],
    });
    const res = await handle(new Request(BASE + "/api/metrics"), { ASSETS: { fetch: vi.fn() } }, { now: NOW, repository: repo, metrics: memoryStore() });
    const { dataCoverage } = await res.json();
    expect(dataCoverage).toMatchObject({ total: 1, withTime: 1, withPrice: 0, withTickets: 1, complete: 0 });
  });
});

// Same cases as tests/test_coverage.py (same definition in Python and JS)
describe("buildCoverage", () => {
  const TODAY = "2026-12-04";
  const price = (checked_on = "2026-12-01") => ({ min: 10, currency: "EUR", source: "https://t.example/p", checked_on });
  const full = (extra = {}) => ({ date: "2027-03-13", time: "21:00", price: price(), ticket_url: "https://t.example/x", ...extra });
  const check = (state) => ({ state, checked_on: "2026-12-01", source: "https://t.example/x" });

  it("empty", () => {
    expect(buildCoverage([], TODAY)).toEqual({
      total: 0, withTime: 0, withPrice: 0, withTickets: 0, complete: 0,
      rates: { withTime: 0, withPrice: 0, withTickets: 0, complete: 0 },
    });
  });
  it("partial, ignoring past concerts", () => {
    const cov = buildCoverage([full(), { date: "2027-03-13", time: "20:00" }, { date: "2026-01-01", time: "20:00" }, { date: "2027-03-13", ticket_url: "https://t.example/y" }], TODAY);
    expect([cov.total, cov.withTime, cov.withPrice, cov.withTickets, cov.complete]).toEqual([3, 2, 1, 2, 1]);
    expect(cov.rates.complete).toBe(0.3333);
  });
  it("stale price does not count (14 days still does)", () => {
    expect(buildCoverage([full({ price: price("2026-11-01") }), full({ price: price("2026-11-20") })], TODAY).withPrice).toBe(1);
  });
  it("broken and mismatch tickets do not count", () => {
    const cov = buildCoverage([full({ ticket_check: check("broken") }), full({ ticket_check: check("mismatch") }), full({ ticket_check: check("ok") })], TODAY);
    expect([cov.withTickets, cov.complete]).toEqual([1, 1]);
  });
  it("an event in progress is upcoming", () => {
    expect(buildCoverage([{ date: "2026-12-01", date_end: "2026-12-06" }], TODAY).total).toBe(1);
  });
});

describe("MetricsDO and config", () => {
  it("keeps counters in its storage and holds nothing else", async () => {
    const map = new Map();
    const storage = { get: async (k) => map.get(k), put: async (k, v) => { map.set(k, v); } };
    const dobj = new MetricsDO({ storage });
    await dobj.fetch(new Request("https://m/record", { method: "POST", body: JSON.stringify(visit(2, true)) }));
    const counters = await (await dobj.fetch(new Request("https://m/counters"))).json();
    expect(counters.visits).toBe(1);
    expect([...map.keys()]).toEqual(["counters"]);
  });
  it("wrangler declares the binding, the migration and /metrics, and the Worker exports the class", async () => {
    const config = readFileSync("wrangler.jsonc", "utf8");
    expect(config).toContain('"METRICS"');
    expect(config).toContain("new_sqlite_classes");
    expect(config).toContain('"run_worker_first": ["/*"]');
    expect((await import("../worker/index.js")).MetricsDO).toBe(MetricsDO);
  });
  it("the /metrics page is noindex and not in the sitemap", async () => {
    const html = "<html><head><title>x</title></head><body></body></html>";
    const env = { ASSETS: { fetch: vi.fn(async () => new Response(html, { headers: { "content-type": "text/html" } })) } };
    const res = await handle(new Request(BASE + "/metrics"), env, { now: NOW, repository });
    expect(await res.text()).toContain('<meta name="robots" content="noindex">');
    const map = await handle(new Request(BASE + "/sitemap.xml"), env, { now: NOW, repository });
    expect(await map.text()).not.toContain("/metrics");
  });
});

describe("reminder_add (BOLO-149)", () => {
  const known = async () => true;
  it("validates channel and milestone and rejects band_id and foreign keys", async () => {
    const { validateEvent } = await import("../worker/metrics.js");
    expect((await validateEvent({ name: "reminder_add", channel: "ics", milestone: "presale" }, known)).event).toEqual({ name: "reminder_add", channel: "ics", milestone: "presale" });
    for (const bad of [
      { name: "reminder_add", channel: "ics" },
      { name: "reminder_add", channel: "sms", milestone: "presale" },
      { name: "reminder_add", channel: "ics", milestone: "presale", band_id: "x" },
      { name: "visit", favorites_count: 0, returning: false, channel: "ics" },
    ]) expect((await validateEvent(bad, known)).error).toBeTruthy();
  });
  it("aggregates counters without slug", async () => {
    const c = applyEvent(emptyCounters(), { name: "reminder_add", channel: "google", milestone: "on_sale" });
    expect(c.reminders).toMatchObject({ google: 1, on_sale: 1, ics: 0 });
    expect(c.bands).toEqual({});
  });
});
