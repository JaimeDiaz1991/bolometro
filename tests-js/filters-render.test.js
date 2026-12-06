// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderList } from "../web/src/render.js";
import { setLanguage } from "../web/src/i18n.js";
import es from "../web/src/locales/es.json";
import en from "../web/src/locales/en.json";

function concert(date, city, extra = {}) {
  return { date, fullDate: date, dateParts: { day: "1", month: "m", weekday: "w" }, isNext: false, daysLeft: null,
    timeInfo: "21:00", when: date, time: "21:00", timePending: false, city, venue: "Sala", ticketUrl: null, ...extra };
}
const view = () => ({
  updated: "2026-12-02", sources: [],
  concerts: [concert("2027-03-05", "Burgos", { isNext: true }), concert("2027-03-20", "Bilbao"),
    concert("2027-04-02", "Burgos")],
});

import { cityButtons, clickCity, clickStyle, pressedCity, pressedStyle, styleButtons } from "./helpers/filter-bar.js";

let container;
beforeEach(() => {
  setLanguage("es", { storage: null });
  document.body.innerHTML = "";
  container = document.createElement("div");
  document.body.append(container);
});

const city = () => container.querySelector("#filter-city");
const cityValues = () => cityButtons(container).map((b) => b.dataset.city);
const month = () => container.querySelector("#filter-month");
const items = () => container.querySelectorAll("ul#concerts li.concert");
function choose(select, value) {
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

describe("metropolitan area label (BOLO-58)", () => {
  const metroView = () => ({ updated: "2026-12-02", sources: [], concerts: [
    concert("2027-03-05", "Barcelona", { isNext: true }),
    concert("2027-03-20", "L'Hospitalet de Llobregat (Barcelona)", { area: "Barcelona" }),
    concert("2027-04-02", "Burgos")] });
  const labels = () => cityButtons(container).map((b) => b.textContent);
  it("labels only the grouping area and groups its concerts", () => {
    renderList(container, metroView(), {});
    expect(labels()).toEqual(["Todas las ciudades", "Barcelona y \u00e1rea metropolitana", "Burgos"]);
    clickCity(container, "Barcelona");
    expect(items()).toHaveLength(2);
  });
  it("is translated to English", () => {
    setLanguage("en", { storage: null });
    renderList(container, metroView(), {});
    expect(labels()).toContain("Barcelona and metropolitan area");
  });
});

describe("filters in renderList", () => {
  it("has a labelled city group and month select inside the search form", () => {
    renderList(container, view(), {});
    expect(container.querySelector(`#${city().getAttribute("aria-labelledby")}`).textContent).toBe(es.filterCity);
    expect(container.querySelector('label[for="filter-month"]').textContent.length).toBeGreaterThan(0);
    expect(cityValues()).toEqual(["", "Bilbao", "Burgos"]);
    expect(container.querySelector("form[role=search] dialog#filters-panel")).not.toBeNull();
  });

  it("filters the list and updates the counter", () => {
    const state = {};
    renderList(container, view(), state);
    clickCity(container, "Burgos");
    expect(items()).toHaveLength(2);
    expect(container.querySelector(".count").textContent).toBe("2 conciertos");
    choose(month(), "2027-04");
    expect(items()).toHaveLength(1);
    expect(container.querySelector(".count").textContent).toBe("1 concierto");
    expect(document.querySelector("#filter-announcer").textContent).toContain("1 concierto");
  });

  it("keeps focus on the changed control", () => {
    document.body.append(container);
    renderList(container, view(), {});
    clickCity(container, "Burgos");
    expect(document.activeElement.dataset.city).toBe("Burgos");
  });

  it("clear button restores everything and focuses all cities", () => {
    const onFilters = vi.fn();
    renderList(container, view(), {}, { onFilters });
    expect(container.querySelector("button.clear-filters").disabled).toBe(true);
    clickCity(container, "Burgos");
    container.querySelector("button.clear-filters").click();
    expect(items()).toHaveLength(3);
    expect(onFilters).toHaveBeenLastCalledWith({ city: "", month: "", style: "" });
    expect(document.activeElement.dataset.city).toBe("");
  });

  it("calls onFilters with the new filters", () => {
    const onFilters = vi.fn();
    renderList(container, view(), {}, { onFilters });
    choose(month(), "2027-03");
    expect(onFilters).toHaveBeenCalledWith({ city: "", month: "2027-03", style: "" });
  });

  it("preselects initial filters and ignores invalid ones", () => {
    renderList(container, view(), { filters: { city: "Burgos", month: "2027-04" } });
    expect(pressedCity(container)).toBe("Burgos");
    expect(month().value).toBe("2027-04");
    const state = { filters: { city: "Lugo", month: "2030-01" } };
    renderList(container, view(), state);
    expect(items()).toHaveLength(3);
    expect(state.filters).toEqual({ city: "", month: "", style: "" });
  });

  it("shows a specific empty state with the clear button available", () => {
    renderList(container, view(), {});
    clickCity(container, "Bilbao");
    choose(month(), "2027-04");
    const empty = container.querySelector("#no-concerts");
    expect(empty.hidden).toBe(false);
    expect(empty.querySelector("p").textContent).toBe("Ning\u00fan concierto en Bilbao en abril de 2027");
    expect(container.querySelector("button.clear-filters").disabled).toBe(false);
    expect(city()).not.toBeNull();
  });

  it("empty state with only a city", () => {
    const v = view();
    v.concerts = [concert("2027-03-05", "Burgos"), concert("2027-04-05", "Bilbao")];
    renderList(container, v, { filters: { city: "Burgos", month: "2027-04" } });
    expect(container.querySelector("#no-concerts").textContent).toContain("Burgos");
  });

  it("never parses data as HTML", () => {
    const v = view();
    v.concerts[0].city = "<b>X</b>";
    renderList(container, v, {});
    clickCity(container, "<b>X</b>");
    expect(container.querySelector("b")).toBeNull();
    expect(items()).toHaveLength(1);
  });

  it("keeps filters after a language change", () => {
    const state = {};
    renderList(container, view(), state);
    clickCity(container, "Burgos");
    setLanguage("en", { storage: null });
    renderList(container, view(), state);
    expect(pressedCity(container)).toBe("Burgos");
    expect(container.querySelector("#filter-city-label").textContent).toBe(en.filterCity);
    expect(container.querySelector(".count").textContent).toBe("2 concerts");
  });

  it("resets the calendar month when filters change", () => {
    const state = { month: { year: 2027, month: 4 } };
    renderList(container, view(), state);
    clickCity(container, "Bilbao");
    expect(state.month).toEqual({ year: 2027, month: 3 });
  });
});

describe("style select", () => {
  const styles = [{ slug: "punk", name: { es: "Punk", en: "Punk" } }, { slug: "rock", name: { es: "Roca", en: "Rock" } }];
  const style = () => container.querySelector("#filter-style");

  it("has a named chip group in the current language and is shown even with one concert", () => {
    const v = view();
    v.concerts = v.concerts.slice(0, 1);
    const texts = () => styleButtons(container).map((b) => b.textContent);
    renderList(container, v, {}, { styles });
    expect(style().getAttribute("aria-label")).toBe(es.filterStyle);
    expect(texts()).toEqual([es.allStyles, "Punk", "Roca"]);
    setLanguage("en", { storage: null });
    renderList(container, v, {}, { styles });
    expect(texts()).toEqual([en.allStyles, "Punk", "Rock"]);
  });

  it("no style select without styles", () => {
    renderList(container, view(), {});
    expect(style()).toBeNull();
  });

  it("a change calls onStyleChange (no local repaint) with the new filters", () => {
    const onStyleChange = vi.fn();
    renderList(container, view(), {}, { styles, onStyleChange });
    clickStyle(container, "punk");
    expect(onStyleChange).toHaveBeenCalledWith({ city: "", month: "", style: "punk" });
  });

  it("city and month options come from optionConcerts, not the filtered list", () => {
    const v = view();
    v.optionConcerts = v.concerts;
    v.concerts = v.concerts.slice(0, 1);
    renderList(container, v, { filters: { city: "Bilbao", month: "", style: "punk" } }, { styles });
    expect(cityValues()).toEqual(["", "Bilbao", "Burgos"]);
    expect(pressedCity(container)).toBe("Bilbao");
    expect(pressedStyle(container)).toBe("punk");
  });

  it("empty state mentions the style", () => {
    const v = view();
    v.concerts = [];
    v.optionConcerts = [concert("2027-03-05", "Burgos"), concert("2027-04-05", "Bilbao")];
    renderList(container, v, { filters: { city: "", month: "", style: "punk" } }, { styles });
    expect(container.querySelector("#no-concerts p").textContent).toBe(es.noConcertsStyle.replace("{{style}}", "Punk"));
  });

  it("links the band name when linkBands is set", () => {
    const v = view();
    v.concerts[0].artist = "Los Uno";
    v.concerts[0].bandSlug = "los-uno";
    renderList(container, v, {}, { linkBands: true });
    const a = container.querySelector('li a[data-link][href="/bands/los-uno"]');
    expect(a.textContent).toBe("Los Uno");
    renderList(container, v, {});
    expect(container.querySelector("li a[data-link]")).toBeNull();
  });
});

describe("hearts in the list", () => {
  it("concert cards get a heart only when bands are linked", () => {
    const withSlug = { ...view(), concerts: [concert("2027-03-05", "Burgos", { artist: "Los Uno", bandSlug: "los-uno" })] };
    renderList(container, withSlug, {}, { linkBands: true });
    expect(container.querySelectorAll("ul#concerts button.fav")).toHaveLength(1);
    renderList(container, withSlug, {}, { linkBands: false });
    expect(container.querySelectorAll("ul#concerts button.fav")).toHaveLength(0);
  });
});

describe("style select with counters", () => {
  const styles = [
    { slug: "punk", name: { es: "Punk", en: "Punk" }, concerts: 3 },
    { slug: "metal", name: { es: "Metal", en: "Metal" }, concerts: 0 },
  ];
  const opts = () => styleButtons(container);

  it("shows the counter and disables styles with 0", () => {
    renderList(container, view(), {}, { styles });
    expect(opts().map((o) => o.textContent)).toEqual([es.allStyles, "Punk 3", "Metal 0"]);
    expect(opts().map((o) => o.disabled)).toEqual([false, false, true]);
    expect(opts()[2].getAttribute("aria-label")).toBe(`Metal, ${es.styleNoConcerts}`);
  });

  it("keeps the active style selectable even with 0", () => {
    renderList(container, view(), { filters: { city: "", month: "", style: "metal" } }, { styles });
    expect(opts()[2].disabled).toBe(false);
    expect(pressedStyle(container)).toBe("metal");
  });

  it("does not disable anything when concerts is missing", () => {
    renderList(container, view(), {}, { styles: styles.map(({ concerts: _concerts, ...s }) => s) });
    expect(opts().map((o) => o.textContent)).toEqual([es.allStyles, "Punk", "Metal"]);
    expect(opts().some((o) => o.disabled)).toBe(false);
  });

  it("has the text in both languages", () => {
    expect(es.styleNoConcerts).toBeTruthy();
    expect(en.styleNoConcerts).toBeTruthy();
  });
});

describe("invalid URL params are normalized (BOLO-57)", () => {
  it("calls onFilters without invalid values and warns", () => {
    history.replaceState(null, "", "/?ciudad=Narnia&mes=2020-01&estilo=xxx");
    const onFilters = vi.fn();
    renderList(container, view(), { filters: { city: "Narnia", month: "2020-01", style: "xxx" } }, { onFilters });
    expect(onFilters).toHaveBeenCalledTimes(1);
    expect(onFilters.mock.calls[0][0]).toMatchObject({ city: "", month: "", style: "" });
    expect(document.getElementById("toast").textContent).toContain("Ciudad, Mes");
  });
  it("does nothing when the URL is valid", () => {
    history.replaceState(null, "", "/?ciudad=Burgos&mes=2027-03");
    const onFilters = vi.fn();
    renderList(container, view(), { filters: { city: "Burgos", month: "2027-03", style: "" } }, { onFilters });
    expect(onFilters).not.toHaveBeenCalled();
    history.replaceState(null, "", "/");
  });
  it("keeps the URL when there is nothing to validate against", () => {
    history.replaceState(null, "", "/?ciudad=Burgos&estilo=metal");
    const onFilters = vi.fn();
    renderList(container, { updated: "2026-12-02", sources: [], concerts: [] }, { filters: { city: "Burgos", month: "", style: "metal" } }, { onFilters });
    expect(onFilters).not.toHaveBeenCalled();
    history.replaceState(null, "", "/");
  });
});
