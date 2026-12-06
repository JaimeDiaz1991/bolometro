// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import axe from "axe-core";
import { renderList } from "../web/src/render.js";
import { setLanguage } from "../web/src/i18n.js";
import es from "../web/src/locales/es.json";
import en from "../web/src/locales/en.json";

function concert(date, city, artist, slug) {
  return { date, fullDate: date, dateParts: { day: "1", month: "m", weekday: "w" }, isNext: false, daysLeft: null,
    timeInfo: "21:00", when: date, time: "21:00", timePending: false, city, venue: "Sala", ticketUrl: null,
    artist, bandSlug: slug };
}
const view = () => ({
  updated: "2026-12-02", sources: [],
  concerts: [concert("2027-03-05", "Burgos", "Itaca Band", "itaca-band"), concert("2027-03-05", "Santiago", "Ginebras", "ginebras"),
    concert("2027-03-20", "Bilbao", "Itaca Band", "itaca-band")],
});

let container, state;
const items = () => container.querySelectorAll("ul#concerts li.concert");
const dayButton = (date) => container.querySelector(`button.has-concert[data-date="${date}"]`);
const count = () => container.querySelector(".count").textContent;
function mount(lang = "es") {
  setLanguage(lang, { storage: null });
  document.body.innerHTML = "";
  container = document.createElement("div");
  document.body.append(container);
  state = {};
  renderList(container, view(), state, { linkBands: true });
}
beforeEach(() => mount());

describe("calendar day filter (BOLO-52)", () => {
  it("choosing a day keeps only its concerts and updates the counter", () => {
    expect(items()).toHaveLength(3);
    dayButton("2027-03-05").click();
    expect(items()).toHaveLength(2);
    expect(count()).toBe("2 conciertos");
    expect(container.querySelector(".day-detail a.detail-band")).not.toBeNull();
    expect(dayButton("2027-03-20")).not.toBeNull(); // the day can be changed
    dayButton("2027-03-20").click();
    expect(items()).toHaveLength(1);
    expect(count()).toBe("1 concierto");
  });

  it("shows the note with the clear button and the full list comes back", () => {
    dayButton("2027-03-05").click();
    const note = container.querySelector(".day-filter-note");
    expect(note.textContent).toContain("2027-03-05");
    const clear = container.querySelector("button.clear-day");
    expect(clear.textContent).toBe(es.clearDayFilter);
    clear.click();
    expect(items()).toHaveLength(3);
    expect(container.querySelector(".day-filter-note").hidden).toBe(true);
    expect(state.selectedDate).toBeNull();
    expect(document.activeElement).toBe(dayButton("2027-03-05"));
    expect(dayButton("2027-03-05").getAttribute("aria-pressed")).toBe("false");
  });

  it("pressing the day again restores the list", () => {
    dayButton("2027-03-05").click();
    dayButton("2027-03-05").click();
    expect(items()).toHaveLength(3);
    expect(count()).toBe("3 conciertos");
    expect(container.querySelector("button.clear-day")).toBeNull();
  });

  it("changing month or filter clears the day", () => {
    dayButton("2027-03-05").click();
    container.querySelector("[data-nav=next]").click();
    expect(items()).toHaveLength(3);
    container.querySelector("[data-nav=prev]").click();
    dayButton("2027-03-05").click();
    const city = container.querySelector("#filter-city");
    city.value = "Burgos";
    city.dispatchEvent(new Event("change", { bubbles: true }));
    expect(state.selectedDate).toBeNull();
    expect(items()).toHaveLength(1);
    expect(container.querySelector("button.clear-day")).toBeNull();
  });

  it("new texts in English and key parity", () => {
    mount("en");
    dayButton("2027-03-05").click();
    expect(container.querySelector("button.clear-day").textContent).toBe(en.clearDayFilter);
    expect(en.clearDayFilter).not.toBe(es.clearDayFilter);
    expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort());
  });

  it("axe has no violations with a day selected", async () => {
    document.documentElement.lang = "es";
    document.title = "Bolometro";
    dayButton("2027-03-05").click();
    const result = await axe.run(document, { rules: { "color-contrast": { enabled: false }, region: { enabled: false }, "landmark-one-main": { enabled: false }, "page-has-heading-one": { enabled: false } } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  });
});
