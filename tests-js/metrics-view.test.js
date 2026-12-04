// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { setLanguage } from "../web/src/i18n.js";
import { paintMetrics } from "../web/src/metrics-view.js";
import { parseRoute } from "../web/src/router.js";
import es from "../web/src/locales/es.json";
import en from "../web/src/locales/en.json";

beforeEach(() => setLanguage("es", { storage: null }));

describe("metrics panel", () => {
  it("paints the indicators and the top table with text nodes", () => {
    const box = document.createElement("div");
    paintMetrics(box, {
      visits: 4,
      indicators: { visitsWithFavoritesRate: 0.5, averageFavorites: 1.5, returnRateWithFavorites: 0.5, returnRateWithoutFavorites: null, filterUsageRate: 0.25 },
      counts: { filterToggled: 1, ticketClicksFromFavorites: 3 },
      topBands: [{ slug: "x", name: "<b>Alfa</b>", count: 2 }],
    });
    expect(box.querySelectorAll("dt")).toHaveLength(7);
    expect(box.textContent).toContain("50");
    expect(box.querySelector("tbody td").textContent).toBe("<b>Alfa</b>");
    expect(box.querySelector("b")).toBeNull();
    expect(box.textContent).toContain(es.metricsNote);
    expect(es.metricsNote).toMatch(/por visita/);
  });
  it("shows an empty state without division artifacts", () => {
    const box = document.createElement("div");
    paintMetrics(box, { visits: 0, indicators: {}, counts: {}, topBands: [] });
    expect(box.textContent).toContain(es.metricsNoData);
    expect(box.textContent).toContain(es.metricsNoTop);
    expect(box.textContent).not.toMatch(/NaN|Infinity/);
  });
  it("paints the data coverage cards (text nodes) only when the report has them", () => {
    const box = document.createElement("div");
    paintMetrics(box, {
      visits: 0, indicators: {}, counts: {}, topBands: [],
      dataCoverage: { total: 8, withTime: 4, withPrice: 2, withTickets: 6, complete: 1, rates: { withTime: 0.5, withPrice: 0.25, withTickets: 0.75, complete: 0.125 } },
    });
    const section = box.querySelector(".data-coverage");
    expect(section.querySelectorAll("dt")).toHaveLength(4);
    expect(section.textContent).toContain(es.metricsCoverageHeading);
    expect(section.textContent).toMatch(/4\/8 \(50\s%\)/);
    expect(section.textContent).not.toMatch(/NaN|Infinity/);
    paintMetrics(box, { visits: 0, indicators: {}, counts: {}, topBands: [] });
    expect(box.querySelector(".data-coverage")).toBeNull();
    paintMetrics(box, { visits: 0, dataCoverage: { total: 0, withTime: 0, withPrice: 0, withTickets: 0, complete: 0, rates: {} } });
    expect(box.querySelector(".data-coverage").textContent).toContain("0/0");
    expect(box.textContent).not.toMatch(/NaN|Infinity/);
  });
  it("route, locales and no innerHTML", () => {
    expect(parseRoute("/metrics")).toEqual({ name: "metrics" });
    expect(Object.keys(en).filter((k) => /^(metrics|consent)/.test(k))).toEqual(Object.keys(es).filter((k) => /^(metrics|consent)/.test(k)));
    for (const file of ["metrics-view.js", "consent-banner.js", "analytics.js"]) {
      expect(readFileSync(`web/src/${file}`, "utf8")).not.toMatch(/innerHTML/);
    }
  });
});

describe("integration points", () => {
  it("the /metrics route paints the panel with noindex, and a failure shows the error", async () => {
    const { renderRoute } = await import("../web/src/app.js");
    document.head.innerHTML = "";
    document.body.innerHTML = '<h1><span data-i18n="heading">x</span></h1><div id="listing"></div><nav id="extras"></nav>';
    const containers = { listing: document.getElementById("listing"), extras: document.getElementById("extras") };
    await renderRoute(containers, { name: "metrics" }, {
      fetchMetrics: async () => ({ visits: 2, indicators: {}, counts: {}, topBands: [] }),
    });
    expect(containers.listing.querySelectorAll("dt").length).toBe(7);
    expect(document.head.querySelector('meta[name="robots"]')?.content).toBe("noindex");
    await renderRoute(containers, { name: "metrics" }, { fetchMetrics: async () => { throw new Error("x"); } });
    expect(containers.listing.querySelector("dt")).toBeNull();
  });

  it("clicking a ticket link on the favorites view sends the event; the filter toggle too", async () => {
    const { setConsent } = await import("../web/src/consent.js");
    const { renderList } = await import("../web/src/render.js");
    const { vi } = await import("vitest");
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    setConsent("granted");
    (await import("../web/src/favorites.js")).favorites.add("a");
    history.replaceState(null, "", "/favorites");
    const box = document.createElement("div");
    document.body.append(box);
    renderList(box, { sources: [], concerts: [{ date: "2027-01-15", time: null, city: "Bilbao", venue: "R", ticketUrl: "https://t.example/x",
      status: "confirmed", isNext: false, daysLeft: null, bandSlug: "a", bandName: "A" },
      { date: "2027-02-15", time: null, city: "Vigo", venue: "R", ticketUrl: null, status: "confirmed", isNext: false, daysLeft: null, bandSlug: "a", bandName: "A" }] }, {}, { linkBands: true });
    box.querySelector("a.tickets").addEventListener("click", (e) => e.preventDefault());
    box.querySelector("a.tickets").click();
    const bodies = () => fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body).name);
    expect(bodies()).toContain("ticket_click_from_favorites");
    const fav = box.querySelector("#filter-fav");
    fav.click();
    expect(bodies()).toContain("favorites_filter_toggled");
    vi.unstubAllGlobals();
    history.replaceState(null, "", "/");
  });
});
