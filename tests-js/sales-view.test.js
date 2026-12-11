// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { paintSales } from "../web/src/sales-view.js";
import { initI18n } from "../web/src/i18n.js";
import { madridToUtcMs } from "../web/src/shared/dates.ts";

const NOW = new Date(madridToUtcMs("2026-12-08", "12:00"));
const mk = (slug, at, extra = {}) => ({ slug, bandSlug: slug, artist: slug.toUpperCase(), date: "2027-06-01", city: "Madrid", venue: "Sala", fullDate: "1 jun", ticket_url: "https://t.example/e", sale: { on_sale_at: at }, ...extra });

describe("paintSales", () => {
  beforeEach(() => { initI18n(); document.body.innerHTML = '<div id="c"></div>'; });
  it("una h2 por seccion no vacia, con h3 por dia y hora en cada fila", () => {
    const c = document.getElementById("c");
    paintSales(c, [mk("a", "2026-12-10T10:00"), mk("b", "2026-12-12T18:30")], { now: NOW });
    expect(c.querySelectorAll("h2")).toHaveLength(1);
    expect(c.querySelectorAll("h3.day-heading")).toHaveLength(2);
    expect(c.textContent).toContain("18:30");
    expect(c.querySelector("a[data-link]")).not.toBeNull();
  });
  it("vacio honesto con enlace a la agenda", () => {
    const c = document.getElementById("c");
    paintSales(c, [mk("a", null)], { now: NOW });
    expect(c.querySelectorAll("h2")).toHaveLength(0);
    expect(c.querySelector("#sales-empty")).not.toBeNull();
    expect(c.querySelector("#sales-empty a").getAttribute("href")).toBe("/");
  });
  it("boton de calendario solo con favoritos", () => {
    const c = document.getElementById("c");
    paintSales(c, [mk("a", "2026-12-10T10:00")], { now: NOW });
    expect(c.querySelector(".sales-calendar")).toBeNull();
    paintSales(c, [mk("a", "2026-12-10T10:00")], { now: NOW, favorites: new Set(["a"]), favoriteSlugs: ["a"] });
    expect(c.querySelector(".sales-calendar").getAttribute("href")).toMatch(/\/ical\/favorites\.ics\?g=a$/);
  });
});
