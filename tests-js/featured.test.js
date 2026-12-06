// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { renderList } from "../web/src/render.js";
import { canFeature, pickFeatured, stampKind } from "../web/src/featured.js";
import es from "../web/src/locales/es.json";
import { setLanguage } from "../web/src/i18n.js";

function concert(date, city, extra = {}) {
  return { date, fullDate: date, dateParts: { day: "1", month: "m", weekday: "w" }, isNext: false, daysLeft: null, daysTo: null, artist: `Banda ${city}`,
    bandSlug: city.toLowerCase(), timeInfo: "21:00", when: date, time: "21:00", timePending: false, city, venue: "Sala X", ticketUrl: null, slug: `c-${city}`, ...extra };
}
const view = (first = {}) => ({ updated: "2026-12-02", sources: [],
  concerts: [concert("2027-03-05", "Burgos", { isNext: true, daysTo: 3, ...first }), concert("2027-03-20", "Bilbao"), concert("2027-04-02", "Madrid")] });
let container;
beforeEach(() => {
  setLanguage("es", { storage: null });
  document.body.innerHTML = "";
  container = document.createElement("div");
  document.body.append(container);
});
const paint = (v, state = {}) => renderList(container, v, state, { linkBands: true, featured: true });

describe("featured next concert", () => {
  it("without filters it paints and the list starts at the second", () => {
    paint(view());
    expect(container.querySelector(".featured")).not.toBeNull();
    expect(container.querySelector(".featured-band").textContent).toBe("Banda Burgos");
    expect(container.querySelectorAll("ul#concerts li.concert")).toHaveLength(2);
    expect(container.querySelector("ul#concerts").textContent).not.toContain("Banda Burgos");
    expect(container.querySelector(".featured-stamp").textContent).toBe(es.daysLeft_other.replace("{{count}}", "3"));
  });
  it("hidden with city, search, dates or map-city filters", () => {
    for (const state of [{ filters: { city: "Burgos", month: "", style: "" } }, { filters: { city: "", month: "", style: "", q: "banda" } },
      { filters: { city: "", style: "", from: "2027-03-01", to: "2027-12-31" } }, { filters: { city: "", month: "", style: "" }, mapCity: "Burgos" }]) {
      paint(view(), state);
      expect(container.querySelector(".featured")).toBeNull();
      expect(container.querySelectorAll("ul#concerts li.concert").length).toBeGreaterThan(0);
    }
    paint(view(), { filters: { city: "", month: "", style: "", q: "banda" } });
    expect(container.querySelectorAll("ul#concerts li.concert")).toHaveLength(3);
  });
  it("pure rules", () => {
    expect(canFeature({ filters: { city: "", month: "", style: "" } })).toBe(true);
    expect(canFeature({ filters: { city: "x" } })).toBe(false);
    expect(canFeature({ filters: { onlyFavorites: true } })).toBe(false);
    expect(pickFeatured(view().concerts, { filters: { style: "metal" } })).toBeNull();
    expect([0, 1, 5, -1, null].map(stampKind)).toEqual(["today", "tomorrow", "days", null, null]);
  });
  it("today and tomorrow", () => {
    paint(view({ daysTo: 0 }));
    expect(container.querySelector(".featured-stamp").textContent).toBe(es.today);
    paint(view({ daysTo: 1 }));
    expect(container.querySelector(".featured-stamp").textContent).toBe(es.tomorrow);
  });
  it("price button, no gap when missing, full accessible names", () => {
    paint(view({ ticketUrl: "https://t.example/x", price: { text: "44 €" } }));
    const link = container.querySelector(".featured .tickets");
    expect(link.textContent).toBe(`${es.tickets} · 44 €`);
    for (const node of [link, container.querySelector(".featured .add-to-calendar")]) {
      const name = node.getAttribute("aria-label");
      for (const part of ["Banda Burgos", "Sala X", "Burgos", "2027-03-05"]) expect(name).toContain(part);
    }
    expect(link.getAttribute("aria-label").startsWith(`${es.tickets} · 44 €`)).toBe(true);
    expect(container.querySelector(".featured-pending")).toBeNull();
    paint(view({ ticketUrl: "https://t.example/x", price: null }));
    expect(container.querySelector(".featured .tickets").textContent).toBe(es.tickets);
    expect(container.querySelector(".featured-pending").textContent).toBe(es.pricePending);
    expect(container.querySelector(".featured").textContent).not.toMatch(/Entradas ·\s*($|\s)/);
  });
  it("no tickets: concert page", () => {
    paint(view());
    const link = container.querySelector(".featured .concert-link");
    expect(link.textContent).toBe(es.concertPage);
    expect(link.getAttribute("aria-label")).toContain("Sala X");
  });
});
