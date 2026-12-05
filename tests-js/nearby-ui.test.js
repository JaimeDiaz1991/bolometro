// @vitest-environment happy-dom
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderList } from "../web/src/render.js";
import { setLanguage } from "../web/src/i18n.js";
import { getUserPosition, setUserPosition } from "../web/src/nearby.js";

const concert = (date, city, lat, lon) => ({ date, fullDate: date, dateParts: { day: "1", month: "m", weekday: "w" }, isNext: false, daysLeft: null,
  timeInfo: "21:00", when: date, time: "21:00", timePending: false, city, lat, lon, venue: "Sala", ticketUrl: null, artist: "A", bandSlug: "a" });
const view = () => ({ updated: "2026-12-02", sources: [], concerts: [
  concert("2027-03-05", "Madrid", 40.4168, -3.7038), concert("2027-03-20", "Toledo", 39.8628, -4.0273),
  concert("2027-04-02", "Burgos", 42.3439, -3.697), concert("2027-04-09", "Sin", null, null)] });

let container;
let state;
let filtersSeen;
const draw = () => renderList(container, view(), state, { linkBands: [], onFilters: (f) => { filtersSeen = f; } });
const cities = () => [...container.querySelectorAll("ul#concerts li.concert")].map((li) => li.textContent);
const count = () => container.querySelectorAll("ul#concerts li.concert").length;
function choose(select, value) {
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

beforeEach(() => {
  setLanguage("es", { storage: null });
  setUserPosition(null);
  document.body.innerHTML = "";
  container = document.createElement("div");
  document.body.append(container);
  state = { filters: {} };
  filtersSeen = null;
});
afterEach(() => { vi.unstubAllGlobals(); setUserPosition(null); });

describe("origin city and radius", () => {
  it("lists only cities with coordinates as origins", () => {
    draw();
    const options = [...container.querySelectorAll("#filter-near option")].map((o) => o.textContent);
    expect(options).toEqual(["Sin filtro de distancia", "Burgos", "Madrid", "Toledo"]);
    expect(container.querySelector("#filter-radius").disabled).toBe(true);
  });
  it("filters by radius and writes the city to the filters (shareable)", () => {
    draw();
    choose(container.querySelector("#filter-near"), "Madrid");
    expect(filtersSeen.near).toEqual({ city: "Madrid", radius: 50 });
    expect(count()).toBe(1);
    choose(container.querySelector("#filter-radius"), "100");
    expect(filtersSeen.near.radius).toBe(100);
    expect(count()).toBe(2);
    choose(container.querySelector("#filter-near"), "");
    expect(filtersSeen.near).toBeUndefined();
    expect(count()).toBe(4);
  });
  it("explains an empty result", () => {
    state.filters = { near: { city: "Burgos", radius: 25 } };
    draw();
    expect(container.querySelector("#no-concerts").textContent).toContain("25 km");
  });
});

describe("geolocation", () => {
  const stubGeo = (impl) => {
    const getCurrentPosition = vi.fn(impl);
    vi.stubGlobal("navigator", { geolocation: { getCurrentPosition } });
    return getCurrentPosition;
  };
  it("is not requested until the button is pressed", () => {
    const get = stubGeo(() => {});
    draw();
    expect(get).not.toHaveBeenCalled();
  });
  it("success: filters from memory, stores nothing and does not call fetch or write the URL", () => {
    const store = { setItem: vi.fn(), getItem: vi.fn(() => null), removeItem: vi.fn() };
    vi.stubGlobal("localStorage", store);
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    stubGeo((ok) => ok({ coords: { latitude: 39.87, longitude: -4.03 } }));
    draw();
    container.querySelector("#near-me").click();
    expect(getUserPosition()).toEqual({ lat: 39.87, lon: -4.03 });
    expect(filtersSeen.near).toEqual({ geo: true, radius: 50 });
    expect(cities()[0]).toContain("Toledo"); // Madrid is about 70 km away
    expect(count()).toBe(1);
    expect(container.querySelector(".near-status").textContent).toContain("no se guarda");
    expect(store.setItem).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(JSON.stringify(filtersSeen)).not.toContain("39.87");
  });
  it.each([[1, "denegado"], [3, "demasiado"], [2, "No se pudo"]])("error code %i shows a status message and keeps the list", (code, text) => {
    stubGeo((ok, fail) => fail({ code }));
    draw();
    container.querySelector("#near-me").click();
    expect(container.querySelector(".near-status").textContent).toContain(text);
    expect(container.querySelector(".near-status").getAttribute("role")).toBe("status");
    expect(count()).toBe(4);
    expect(getUserPosition()).toBeNull();
  });
  it("without the API it says so", () => {
    vi.stubGlobal("navigator", {});
    draw();
    container.querySelector("#near-me").click();
    expect(container.querySelector(".near-status").textContent).toContain("no permite");
  });
});

describe("map view", () => {
  it("the toggle shows the map, keeps the list and selecting a city filters it", () => {
    draw();
    expect(container.querySelector(".concert-map")).toBeNull();
    container.querySelector("#view-map").click();
    expect(filtersSeen.view).toBe("map");
    expect(container.querySelector("#view-map").getAttribute("aria-pressed")).toBe("true");
    expect(container.querySelectorAll(".map-pin")).toHaveLength(3);
    container.querySelector('.map-pin[data-city="Madrid"]').dispatchEvent(new Event("click"));
    expect(count()).toBe(1);
    expect(container.querySelector(".map-city-note").hidden).toBe(false);
    container.querySelector(".map-city-note button").click();
    expect(count()).toBe(4);
    container.querySelector("#view-list").click();
    expect(container.querySelector(".concert-map")).toBeNull();
  });
  it("the filter bar and the map have no axe violations", async () => {
    state.filters = { view: "map", near: { city: "Madrid", radius: 100 } };
    draw();
    const result = await axe.run(container, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(result.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  });
});
