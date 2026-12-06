// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderList } from "../web/src/render.js";
import { setLanguage } from "../web/src/i18n.js";

const concert = (date, city) => ({ date, fullDate: date, dateParts: { day: "1", month: "m", weekday: "w" }, isNext: false,
  daysLeft: null, timeInfo: "21:00", when: date, time: "21:00", timePending: false, city, venue: "Sala", ticketUrl: null });
const view = () => ({ updated: "2026-12-02", sources: [], concerts: [concert("2027-01-10", "Burgos"), concert("2027-02-15", "Bilbao")] });

let container;
let state;
const $ = (s) => container.querySelector(s);
const items = () => container.querySelectorAll("ul#concerts li.concert");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-07T12:00:00Z"));
  setLanguage("es", { storage: null });
  document.body.replaceChildren();
  container = document.createElement("div");
  document.body.append(container);
  state = {};
  renderList(container, view(), state);
  $("#dates-toggle").click();
});

describe("date picker (BOLO-111)", () => {
  it("names the button, the days and today; past days are disabled", () => {
    expect($("#dates-toggle").getAttribute("aria-controls")).toBe("dates-panel");
    expect($("#dates-toggle").getAttribute("aria-expanded")).toBe("true");
    expect($("#day-2027-01-10").getAttribute("aria-label")).toBe("10 de enero, hay conciertos");
    expect($("#day-2027-01-11").getAttribute("aria-label")).toBe("11 de enero");
    expect($("#day-2026-12-07").getAttribute("aria-current")).toBe("date");
    expect($("#day-2026-12-06").disabled).toBe(true);
    expect($("[style]")).toBeNull();
  });

  it("two taps make a range, keeping the sheet open, the focus and the month", () => {
    $("#dates-next").click();
    $("#day-2027-02-15").click();
    expect(document.activeElement.id).toBe("day-2027-02-15");
    expect($("#dates-panel").open).toBe(true);
    expect(state.datesMonth).toBe(1);
    $("#day-2027-01-10").click();
    expect(state.filters).toMatchObject({ from: "2027-01-10", to: "2027-02-15" });
    expect(items()).toHaveLength(2);
    expect($("#day-2027-01-20").getAttribute("aria-pressed")).toBe("true");
    expect($(".filter-tag").textContent).toContain("10 ene – 15 feb");
  });

  it("dots follow the other filters", () => {
    [...container.querySelectorAll("#filter-city button")].find((b) => b.dataset.city === "Bilbao").click();
    expect($("#day-2027-01-10").querySelector(".date-dot")).toBeNull();
    expect($("#day-2027-02-15").querySelector(".date-dot")).not.toBeNull();
  });

  it("arrows name the destination month; the previous one starts disabled", () => {
    expect($("#dates-prev").disabled).toBe(true);
    expect($("#dates-next").getAttribute("aria-label")).toContain("enero de 2027");
  });

  it("shortcut, clear and «Ver N»", () => {
    $("#preset-weekend").click();
    expect($("#preset-weekend").getAttribute("aria-pressed")).toBe("true");
    expect($("#dates-panel .show-results").textContent).toContain("0");
    $("#dates-clear").click();
    expect(state.filters.from).toBeUndefined();
    expect(document.activeElement.id).toBe("preset-any");
    $("#dates-panel .show-results").click();
    expect($("#dates-panel").open).toBe(false);
  });
});
