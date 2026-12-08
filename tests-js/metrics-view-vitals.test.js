// @vitest-environment happy-dom
// BOLO-97: Core Web Vitals section in /metrics (text nodes only, colour plus text).
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { setLanguage } from "../web/src/i18n.js";
import { paintMetrics } from "../web/src/metrics-view.js";
import es from "../web/src/locales/es.json";
import en from "../web/src/locales/en.json";

beforeEach(() => setLanguage("es", { storage: null }));

const report = { visits: 0, indicators: {}, counts: {}, topBands: [] };
const point = (date, p75, samples = 10) => ({ date, p75, samples, good: samples, ni: 0, poor: 0 });
const vitals = {
  days: ["2026-12-01", "2026-12-02"],
  series: [
    { route: "/", device: "mobile", metric: "LCP", points: [point("2026-12-01", 1800), point("2026-12-02", 3000)] },
    { route: "/", device: "mobile", metric: "INP", points: [point("2026-12-02", 600)] },
    { route: "/", device: "mobile", metric: "CLS", points: [point("2026-12-02", 0.05)] },
    { route: "/favorites", device: "desktop", metric: "LCP", points: [point("2026-12-02", null, 2)] },
  ],
};

describe("vitals section", () => {
  it("is absent without vitals data (null) and shows an empty state with empty series", () => {
    const box = document.createElement("div");
    paintMetrics(box, report, null);
    expect(box.querySelector(".web-vitals")).toBeNull();
    paintMetrics(box, report, { days: [], series: [] });
    expect(box.querySelector(".web-vitals").textContent).toContain(es.vitalsNoData);
  });
  it("paints the route x device table with value and rating as text", () => {
    const box = document.createElement("div");
    paintMetrics(box, report, vitals);
    const rows = [...box.querySelectorAll(".web-vitals tbody tr")];
    expect(rows).toHaveLength(2);
    const first = rows[0].textContent;
    expect(first).toContain("3000");
    expect(first).toContain(es.vitalsRatingNeedsImprovement);
    expect(first).toContain(es.vitalsRatingPoor); // INP 600 ms
    expect(first).toContain(es.vitalsRatingGood); // CLS 0.05
    expect(rows[1].textContent).toContain(es.metricsNA); // p75 null: few samples
    expect(box.textContent).not.toMatch(/NaN|undefined|Infinity/);
    expect(box.querySelectorAll(".web-vitals th[scope='col']").length).toBeGreaterThan(3);
  });
  it("the trend is an SVG with role img and a text description", () => {
    const box = document.createElement("div");
    paintMetrics(box, report, vitals);
    const svg = box.querySelector(".web-vitals svg[role='img']");
    expect(svg).not.toBeNull();
    expect(svg.getAttribute("aria-label")).toMatch(/1800/);
    expect(svg.getAttribute("aria-label")).toMatch(/3000/);
  });
  it("no innerHTML and escaped text", () => {
    expect(readFileSync("web/src/metrics-view.js", "utf8")).not.toMatch(/innerHTML/);
    const box = document.createElement("div");
    paintMetrics(box, report, { days: [], series: [{ route: "<b>x</b>", device: "mobile", metric: "LCP", points: [point("2026-12-02", 1000)] }] });
    expect(box.querySelector(".web-vitals b")).toBeNull();
  });
  it("texts in ES and EN", () => {
    for (const key of ["vitalsHeading", "vitalsNote", "vitalsNoData", "vitalsRatingGood", "vitalsRatingNeedsImprovement", "vitalsRatingPoor", "vitalsTrendLabel"]) {
      expect(es[key], key).toBeTruthy();
      expect(en[key], key).toBeTruthy();
    }
    setLanguage("en", { storage: null });
    const box = document.createElement("div");
    paintMetrics(box, report, vitals);
    expect(box.textContent).toContain(en.vitalsHeading);
  });
});

describe("route integration", () => {
  it("the route paints vitals and an endpoint failure does not break the panel", async () => {
    const { renderRoute } = await import("../web/src/app.js");
    document.body.innerHTML = '<h1><span data-i18n="heading">x</span></h1><div id="listing"></div><nav id="extras"></nav>';
    const containers = { listing: document.getElementById("listing"), extras: document.getElementById("extras") };
    const api = { fetchMetrics: async () => ({ visits: 2, indicators: {}, counts: {}, topBands: [] }), fetchVitals: async () => vitals };
    await renderRoute(containers, { name: "metrics" }, api);
    expect(containers.listing.querySelector(".web-vitals")).not.toBeNull();
    await renderRoute(containers, { name: "metrics" }, { ...api, fetchVitals: async () => { throw new Error("x"); } });
    expect(containers.listing.querySelector(".web-vitals")).toBeNull();
    expect(containers.listing.querySelectorAll("dt").length).toBe(7);
  });
});
