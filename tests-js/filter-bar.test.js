// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderList } from "../web/src/render.js";
import { setLanguage } from "../web/src/i18n.js";
import { writeFilters } from "../web/src/filters.js";
import es from "../web/src/locales/es.json";
import { clickCity, clickStyle, pressedCity, styleButtons } from "./helpers/filter-bar.js";

const concert = (date, city) => ({ date, fullDate: date, dateParts: { day: "1", month: "m", weekday: "w" }, isNext: false,
  daysLeft: null, timeInfo: "21:00", when: date, time: "21:00", timePending: false, city, venue: "Sala Uno", ticketUrl: null });
const view = () => ({ updated: "2026-12-02", sources: [],
  concerts: [concert("2027-03-05", "Burgos"), concert("2027-03-20", "Bilbao"), concert("2027-04-02", "Burgos")] });
const styles = [{ slug: "indie", name: { es: "Indie", en: "Indie" }, concerts: 9 },
  { slug: "metal", name: { es: "Metal", en: "Metal" }, concerts: 0 }];

let container;
const $ = (selector) => container.querySelector(selector);
const announced = () => document.querySelector("#filter-announcer")?.textContent;

beforeEach(() => {
  setLanguage("es", { storage: null });
  document.body.replaceChildren();
  container = document.createElement("div");
  document.body.append(container);
});

describe("search bar", () => {
  it("Enter applies the query and moves the focus to the list", () => {
    const state = {};
    renderList(container, view(), state, { linkBands: true });
    const input = $("input[type=search]");
    expect(input.getAttribute("enterkeyhint")).toBe("search");
    expect($(`label[for="${input.id}"]`).classList.contains("visually-hidden")).toBe(true);
    input.value = "Sala";
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(state.filters.q).toBe("Sala");
    expect(document.activeElement).toBe($("#concerts"));
  });
});

describe("filters panel", () => {
  it("counts the active filters and toggles aria-expanded", () => {
    renderList(container, view(), { filters: { city: "Burgos", onlyFavorites: true } });
    const toggle = $("#filters-toggle");
    expect(toggle.textContent).toBe(`${es.filtersButton} (2)`);
    expect(toggle.getAttribute("aria-controls")).toBe("filters-panel");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    toggle.click();
    expect($("#filters-panel").open).toBe(true);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    $("#filters-panel .show-results").click();
    expect($("#filters-panel").open).toBe(false);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(toggle);
  });

  it("stays open after choosing a city", () => {
    renderList(container, view(), {});
    $("#filters-toggle").click();
    clickCity(container, "Burgos");
    expect($("#filters-panel").open).toBe(true);
    expect($("#filters-toggle").getAttribute("aria-expanded")).toBe("true");
    expect(pressedCity(container)).toBe("Burgos");
    expect(document.activeElement.dataset.city).toBe("Burgos");
    expect($(".show-results").textContent).toBe("Ver 2 conciertos");
  });
});

describe("style chips", () => {
  it("show the count and the ink, disable the empty ones and toggle the URL style", () => {
    const onFilters = vi.fn();
    renderList(container, view(), {}, { styles, onFilters });
    const [all, indie, metal] = styleButtons(container);
    expect(all.getAttribute("aria-pressed")).toBe("true");
    expect(indie.textContent).toBe("Indie 9");
    expect(indie.classList.contains("tint-indie")).toBe(true);
    expect(metal.disabled).toBe(true);
    expect(announced()).toBe("");
    indie.click();
    expect(writeFilters(onFilters.mock.lastCall[0])).toBe("?estilo=indie");
    expect(announced()).toBe("Indie: 3 conciertos");
    clickStyle(container, "indie");
    expect(writeFilters(onFilters.mock.lastCall[0])).toBe("");
    expect(announced()).toBe("3 conciertos");
  });
});

describe("status line and empty state", () => {
  it("shows the checked date and one removable tag per filter", () => {
    renderList(container, view(), { filters: { city: "Burgos", from: "2027-04-01", to: "2027-04-30" } });
    expect($(".count").textContent).toBe("1 concierto");
    expect($(".checked-on").textContent).toContain("Datos comprobados el");
    const tags = () => [...container.querySelectorAll(".filter-tag")];
    expect(tags()).toHaveLength(2);
    expect(tags()[0].getAttribute("aria-label")).toBe("Quitar filtro: Burgos");
    tags()[0].click();
    expect(tags()).toHaveLength(1);
    expect($(".count").textContent).toBe("1 concierto");
  });

  it("offers to clear the filters when nothing matches", () => {
    renderList(container, view(), { filters: { city: "Bilbao", month: "2027-04" } });
    expect($("#no-concerts .empty-title").textContent).toBe(es.emptyTitle);
    $("#no-concerts .empty-clear").click();
    expect($("#no-concerts").hidden).toBe(true);
    expect($(".count").textContent).toBe("3 conciertos");
  });
});

describe("review fixes", () => {
  it("renders a single list/map switch", () => {
    const withPlaces = { ...view(), concerts: view().concerts.map((c) => ({ ...c, lat: 42, lon: -3 })) };
    renderList(container, withPlaces, {}, { linkBands: true });
    expect(container.querySelectorAll(".view-toggle")).toHaveLength(1);
    expect(container.querySelectorAll("#view-map")).toHaveLength(1);
  });

  it("announces inside the modal sheet, only once", () => {
    vi.useFakeTimers();
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    renderList(container, view(), {});
    $("#filters-toggle").click();
    clickCity(container, "Burgos");
    const region = $("#filters-panel [role=status].sheet-status");
    expect(region.textContent).toBe("");
    vi.runAllTimers();
    expect(region.textContent).toBe("Burgos: 2 conciertos");
    expect(announced()).toBe("");
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
});
