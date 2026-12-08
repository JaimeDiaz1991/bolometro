// BOLO-97: POST/GET /api/vitals (Core Web Vitals RUM) and its pure aggregation.
import { describe, expect, it, vi } from "vitest";
import { handle } from "../worker/index.js";
import { MetricsDO } from "../worker/metrics.js";
import { MAX_VITALS_PER_DAY, applyVital, buildVitalsReport, percentile, pruneVitals, validateVital, RETENTION_DAYS } from "../worker/vitals.js";
import { createRepository } from "../worker/repository.js";

const BASE = "https://bolometro.example";
const NOW = new Date("2026-12-02T10:00:00Z");
const repository = createRepository({ bands: [], styles: [] });
const lcp = (value = 1800, extra = {}) => ({ name: "LCP", value, rating: "good", route: "/", device: "mobile", ...extra });

function memoryStore() {
  let store = {};
  return {
    recordVital: vi.fn(async (v, day) => { store = applyVital(store, v, day); }),
    vitals: async () => store,
  };
}
const post = (store, body, init = {}) =>
  handle(new Request(BASE + "/api/vitals", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), ...init, headers: { "content-type": "application/json", ...init.headers } }),
    { ASSETS: { fetch: vi.fn() } }, { now: NOW, repository, metrics: store });
const get = (store, init = {}) =>
  handle(new Request(BASE + "/api/vitals", init), { ASSETS: { fetch: vi.fn() } }, { now: NOW, repository, metrics: store });

describe("POST /api/vitals: content-type and daily cap", () => {
  const json = {};
  it("rejects a body that is not JSON by content-type (415) and without a header", async () => {
    const store = memoryStore();
    expect((await post(store, lcp(), { headers: { "content-type": "text/plain" } })).status).toBe(415);
    expect(store.recordVital).not.toHaveBeenCalled();
    expect((await post(store, lcp(), json)).status).toBe(204);
  });
  it("answers 429 when the store reports the cap", async () => {
    const store = { recordVital: async () => false, vitals: async () => ({}) };
    expect((await post(store, lcp(), json)).status).toBe(429);
  });
  it("the DO stops counting a series at the daily cap, but another series and another day still count", async () => {
    const data = new Map([["vitals", { "2026-12-02": { "LCP|/|mobile": { n: MAX_VITALS_PER_DAY, sum: 0, good: 0, ni: 0, poor: 0, buckets: [], phases: {} } } }]]);
    const storage = { get: async (k) => data.get(k), put: async (k, v) => { data.set(k, v); } };
    const dobj = new MetricsDO({ storage });
    const send = (vital, day) => dobj.fetch(new Request("https://metrics/vitals", { method: "POST", body: JSON.stringify({ vital, day }) }));
    expect((await send(lcp(), "2026-12-02")).status).toBe(429);
    expect((await send(lcp(1, { device: "desktop" }), "2026-12-02")).status).toBe(204);
    expect((await send(lcp(), "2026-12-03")).status).toBe(204);
  });
});

describe("validateVital", () => {
  it("accepts a valid metric and rejects anything outside the allowlist", () => {
    expect(validateVital(lcp()).vital).toEqual(lcp());
    const full = lcp(2100, { nav: "navigate", attr: { phase: "load-delay", element: "img" } });
    expect(validateVital(full).vital).toEqual(full);
  });
  it.each([
    ["unknown key", { ...lcp(), url: "https://x" }],
    ["unknown metric", lcp(1, { name: "FID" })],
    ["negative value", lcp(-1)],
    ["NaN value", lcp(Number.NaN)],
    ["value as text", lcp("12")],
    ["LCP out of range", lcp(60001)],
    ["CLS out of range", { ...lcp(), name: "CLS", value: 10.5 }],
    ["invalid rating", lcp(1, { rating: "ok" })],
    ["route with a slug", lcp(1, { route: "/bands/alfa" })],
    ["unknown route", lcp(1, { route: "/otra" })],
    ["invalid device", lcp(1, { device: "tablet" })],
    ["invalid nav", lcp(1, { nav: "x" })],
    ["attr with a selector", lcp(1, { attr: { selector: "div > img" } })],
    ["attr with a free value", lcp(1, { attr: { phase: "http://x" } })],
    ["array", []],
    ["null", null],
  ])("rejects %s", (_n, body) => expect(validateVital(body).error).toBeTruthy());
  it("accepts decimal CLS and normalized routes", () => {
    expect(validateVital({ name: "CLS", value: 0.07, rating: "good", route: "/conciertos/:slug", device: "desktop" }).vital.value).toBe(0.07);
  });
});

describe("aggregation", () => {
  const bounds = [10, 20, 30, Infinity];
  it("percentile interpolates inside the bucket", () => {
    // 4 samples in [0,10), 4 in [10,20): p75 is halfway through the second bucket
    expect(percentile(bounds, [4, 4, 0, 0], 0.75)).toBeCloseTo(15, 5);
    expect(percentile(bounds, [0, 0, 0, 0], 0.75)).toBeNull();
  });
  it("applyVital accumulates per day, route, device and metric without single values", () => {
    let s = applyVital({}, lcp(1000), "2026-12-02");
    s = applyVital(s, lcp(3000, { rating: "needs-improvement" }), "2026-12-02");
    s = applyVital(s, lcp(5000, { rating: "poor", attr: { phase: "ttfb" } }), "2026-12-02");
    const series = s["2026-12-02"]["LCP|/|mobile"];
    expect(series.n).toBe(3);
    expect(series.sum).toBe(9000);
    expect(series.good + series.ni + series.poor).toBe(3);
    expect([series.good, series.ni, series.poor]).toEqual([1, 1, 1]);
    expect(series.phases).toEqual({ ttfb: 1 });
    expect(JSON.stringify(s)).not.toContain("3000,");
  });
  it("does not mutate the input and prunes to 30 days", () => {
    const old = { "2026-10-01": { "LCP|/|mobile": { n: 1 } }, "2026-11-20": { "LCP|/|mobile": { n: 1 } } };
    const copy = JSON.stringify(old);
    const s = applyVital(old, lcp(), "2026-12-02");
    expect(JSON.stringify(old)).toBe(copy);
    expect(Object.keys(s)).toEqual(["2026-11-20", "2026-12-02"]);
    expect(RETENTION_DAYS).toBe(30);
    expect(Object.keys(pruneVitals(old, "2026-12-02"))).toEqual(["2026-11-20"]);
  });
  it("buildVitalsReport gives p75 only with a minimum of samples", () => {
    let s = {};
    for (let i = 0; i < 5; i++) s = applyVital(s, lcp(1000 + i * 100), "2026-12-02");
    s = applyVital(s, lcp(2000, { route: "/favorites" }), "2026-12-02");
    const report = buildVitalsReport(s);
    const home = report.series.find((x) => x.route === "/");
    expect(home.points[0].samples).toBe(5);
    expect(home.points[0].p75).toBeGreaterThan(0);
    expect(home.points[0].good).toBe(5);
    expect(report.series.find((x) => x.route === "/favorites").points[0].p75).toBeNull();
    expect(report.days).toEqual(["2026-12-02"]);
  });
});

describe("POST /api/vitals", () => {
  it("204, no-store, no cookies; records with the Madrid day", async () => {
    const store = memoryStore();
    const res = await post(store, lcp());
    expect(res.status).toBe(204);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(store.recordVital).toHaveBeenCalledWith(lcp(), "2026-12-02");
  });
  it("405, 403, 413, 400 and 503", async () => {
    const store = memoryStore();
    expect((await get(store, { method: "PUT", body: "{}" })).status).toBe(405);
    expect((await post(store, lcp(), { headers: { "sec-fetch-site": "cross-site" } })).status).toBe(403);
    expect((await post(store, "x".repeat(2000))).status).toBe(413);
    expect((await post(store, "{no json")).status).toBe(400);
    expect((await post(store, { name: "LCP" })).status).toBe(400);
    expect(store.recordVital).not.toHaveBeenCalled();
    expect((await post(null, lcp())).status).toBe(503);
  });
});

describe("GET /api/vitals", () => {
  it("returns the series with ETag and 304", async () => {
    const store = memoryStore();
    await post(store, lcp());
    const res = await get(store);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.series[0]).toMatchObject({ route: "/", device: "mobile", metric: "LCP" });
    expect(res.headers.get("cache-control")).toContain("s-maxage");
    const etag = res.headers.get("etag");
    expect((await get(store, { headers: { "if-none-match": etag } })).status).toBe(304);
  });
  it("without a store it answers empty", async () => {
    const res = await get(null);
    expect(await res.json()).toEqual({ days: [], series: [] });
  });
});

describe("MetricsDO /vitals", () => {
  it("stores and returns under its own key without touching the counters", async () => {
    const data = new Map();
    const storage = { get: async (k) => data.get(k), put: async (k, v) => { data.set(k, v); } };
    const dobj = new MetricsDO({ storage });
    await dobj.fetch(new Request("https://metrics/vitals", { method: "POST", body: JSON.stringify({ vital: lcp(), day: "2026-12-02" }) }));
    const back = await (await dobj.fetch(new Request("https://metrics/vitals"))).json();
    expect(back["2026-12-02"]["LCP|/|mobile"].n).toBe(1);
    expect(data.has("counters")).toBe(false);
  });
});
