// @vitest-environment happy-dom
import axe from "axe-core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createProjection, groupByCity, MAP_SIZE, renderConcertMap } from "../web/src/concert-map.js";
import { setLanguage } from "../web/src/i18n.js";

const c = (city, lat, lon, venue = "Sala") => ({ city, lat, lon, venue });
const list = [c("Madrid", 40.4168, -3.7038), c("Madrid", 40.4168, -3.7038, "Otra"), c("Bilbao", 43.263, -2.935), c("Sin", null, null)];
beforeEach(() => {
  setLanguage("es", { storage: null });
  document.body.innerHTML = "";
});

describe("groupByCity", () => {
  it("groups by city, counts and drops concerts without coordinates", () => {
    const groups = groupByCity(list);
    expect(groups.map((g) => [g.city, g.count])).toEqual([["Bilbao", 1], ["Madrid", 2]]);
    expect(groups[1].venues).toEqual(["Otra", "Sala"]);
  });
});

describe("createProjection (longitudes negativas)", () => {
  it("no incluye el meridiano 0 en la escala", () => {
    const a = createProjection([{ lat: 40.4, lon: -3.7 }, { lat: 41.6, lon: -0.9 }]);
    const b = createProjection([{ lat: 40.4, lon: 3.7 }, { lat: 41.6, lon: 6.5 }]);
    expect(a.pxPerKm).toBeCloseTo(b.pxPerKm, 1);
  });
});

describe("createProjection", () => {
  const points = [{ lat: 36.7, lon: -4.4 }, { lat: 43.3, lon: -2.9 }, { lat: 41.4, lon: 2.2 }];
  const { project, pxPerKm } = createProjection(points);
  it("puts north above and east to the right, inside the box", () => {
    const [south, north, east] = points.map(project);
    expect(north.y).toBeLessThan(south.y);
    expect(east.x).toBeGreaterThan(south.x);
    for (const p of [south, north, east]) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(MAP_SIZE.width);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(MAP_SIZE.height);
    }
    expect(pxPerKm).toBeGreaterThan(0);
  });
  it("copes with a single point and with none", () => {
    const one = createProjection([{ lat: 40, lon: -3 }]).project({ lat: 40, lon: -3 });
    expect(one.x).toBeCloseTo(MAP_SIZE.width / 2);
    expect(Number.isFinite(createProjection([]).project({ lat: 40, lon: -3 }).x)).toBe(true);
  });
});

describe("renderConcertMap", () => {
  it("draws one focusable pin per city with an accessible name starting with the city", () => {
    const node = renderConcertMap(list);
    document.body.append(node);
    const pins = [...node.querySelectorAll(".map-pin")];
    expect(pins.map((p) => p.getAttribute("aria-label"))).toEqual(["Bilbao: 1 concierto", "Madrid: 2 conciertos"]);
    for (const p of pins) {
      expect(p.getAttribute("role")).toBe("button");
      expect(p.getAttribute("tabindex")).toBe("0");
    }
    expect(node.querySelector("svg title").textContent).toBe("Mapa de conciertos por ciudad");
  });
  it("selects with click and with Enter/Space, and a selected pin toggles off", () => {
    const onSelect = vi.fn();
    const node = renderConcertMap(list, { onSelect });
    const [bilbao, madrid] = [...node.querySelectorAll(".map-pin")];
    bilbao.dispatchEvent(new Event("click"));
    madrid.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    madrid.dispatchEvent(new KeyboardEvent("keydown", { key: " " }));
    madrid.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
    expect(onSelect.mock.calls).toEqual([["Bilbao"], ["Madrid"], ["Madrid"]]);
    const again = renderConcertMap(list, { selected: "Madrid", onSelect });
    expect(again.querySelector('[data-city="Madrid"]').getAttribute("aria-pressed")).toBe("true");
    again.querySelector('[data-city="Madrid"]').dispatchEvent(new Event("click"));
    expect(onSelect).toHaveBeenLastCalledWith(null);
  });
  it("draws the radius circle only with an origin", () => {
    expect(renderConcertMap(list).querySelector(".map-radius")).toBeNull();
    const node = renderConcertMap(list, { origin: { lat: 40.4, lon: -3.7 }, radius: 50 });
    expect(Number(node.querySelector(".map-radius").getAttribute("r"))).toBeGreaterThan(0);
  });
  it("without located concerts says so and draws no svg", () => {
    const node = renderConcertMap([c("Sin", null, null)]);
    expect(node.querySelector("svg")).toBeNull();
    expect(node.textContent).toContain("concierto del listado");
  });
  it("has no axe violations", async () => {
    document.body.innerHTML = "<main></main>";
    document.querySelector("main").append(renderConcertMap(list, { origin: { lat: 40.4, lon: -3.7 }, radius: 50 }));
    const result = await axe.run(document.body, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  });
});
