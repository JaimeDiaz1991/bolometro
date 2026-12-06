// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { renderConcertCard, renderList } from "../web/src/render.js";
import { setLanguage } from "../web/src/i18n.js";
import es from "../web/src/locales/es.json";
import en from "../web/src/locales/en.json";

function concert(date, city = "Burgos", changes = {}) {
  return { date, fullDate: date, dateParts: { day: "1", month: "m", weekday: "w" }, isNext: false, daysLeft: null,
    timeInfo: "21:00", when: date, time: "21:00", timePending: false, city, venue: "Sala", ticketUrl: null,
    artist: "Itaca Band", ...changes };
}
const view = (...concerts) => ({ updated: "2026-12-02", sources: [], artist: "Itaca Band", concerts });
let container;
beforeEach(() => {
  setLanguage("es", { storage: null });
  document.body.innerHTML = "";
  container = document.createElement("div");
  document.body.append(container);
});

describe("grouping by month", () => {
  it("renders one heading per month, in order, with its concerts inside", () => {
    renderList(container, view(concert("2027-02-05"), concert("2027-02-20", "Vigo"), concert("2027-03-01", "Leon")));
    const groups = [...container.querySelectorAll("ul#concerts > li.month-group")];
    expect(groups).toHaveLength(2);
    expect(groups.map((g) => g.querySelector("h2.month-heading .month-name").textContent.toLowerCase() + " " + g.querySelector(".month-year").textContent)).toEqual(["febrero 2027", "marzo 2027"]);
    expect(groups.map((g) => g.querySelector(".month-count").textContent)).toEqual(["02 fechas", "01 fecha"]);
    // filas numeradas dentro del mes
    expect([...groups[0].querySelectorAll(".row-no")].map((n) => n.textContent)).toEqual(["Nº 01", "Nº 02"]);
    expect(groups[0].querySelectorAll("li.concert")).toHaveLength(2);
    expect(groups[1].querySelectorAll("li.concert")).toHaveLength(1);
  });

  it("also renders the heading with a single month", () => {
    renderList(container, view(concert("2027-02-05"), concert("2027-02-20", "Vigo")));
    expect(container.querySelectorAll("h2.month-heading")).toHaveLength(1);
    expect(container.querySelectorAll("ul#concerts li.concert")).toHaveLength(2);
  });

  it("selecting a day leaves one month with a single heading", () => {
    renderList(container, view(concert("2027-02-05"), concert("2027-03-01", "Leon")), {});
    container.querySelector('button.has-concert[data-date="2027-02-05"]').click();
    expect(container.querySelectorAll(".month-heading")).toHaveLength(1);
    expect(container.querySelectorAll("li.concert")).toHaveLength(1);
  });

  it("renderConcertCard does not group", () => {
    renderConcertCard(container, concert("2027-02-05"));
    expect(container.querySelector(".month-heading")).toBeNull();
    expect(container.querySelectorAll("li.concert")).toHaveLength(1);
  });
});

describe("actions menu texts", () => {
  it.each(["moreActions", "moreActionsFor", "calendarIcs", "calendarIcsFor", "calendarOptions"])("%s exists in es and en", (key) => {
    expect(es[key]).toBeTruthy();
    expect(en[key]).toBeTruthy();
  });
  it("moreActionsFor starts with the visible text", () => {
    expect(es.moreActionsFor.startsWith(es.moreActions)).toBe(true);
    expect(en.moreActionsFor.startsWith(en.moreActions)).toBe(true);
  });
});

describe("actions in the card", () => {
  const menuOf = () => container.querySelector("li.concert .actions-menu");
  it("tickets is the primary action and the rest goes in the menu", () => {
    renderList(container, view(concert("2027-02-05", "Burgos", { ticketUrl: "https://t.example/x", slug: "a-b" })));
    const row = container.querySelector(".row-actions");
    expect(row.querySelector(":scope > a.tickets")).not.toBeNull();
    expect(container.querySelector(".row-fixed > .actions-wrap button.more-actions")).not.toBeNull();
    // mobile: tickets also inside the menu (hidden on wide rows by CSS)
    expect(menuOf().querySelector("a.menu-only-narrow")).not.toBeNull();
    for (const sel of [".share", ".add-to-calendar", ".google-calendar", ".directions"]) expect(menuOf().querySelector(sel)).not.toBeNull();
    expect(menuOf().hidden).toBe(true);
  });

  it("without tickets the concert page is primary", () => {
    renderList(container, view(concert("2027-02-05", "Burgos", { slug: "a-b" })));
    expect(container.querySelector(".concert-actions > a.concert-link")).not.toBeNull();
    expect(menuOf().querySelector(".concert-link")).toBeNull();
  });

  it("without tickets or page, directions is primary", () => {
    renderConcertCard(container, concert("2027-02-05"));
    expect(container.querySelector(".concert-actions > a.directions")).not.toBeNull();
    expect(menuOf().querySelector(".directions")).toBeNull();
  });

  it("cancelled: the menu only has share", () => {
    renderList(container, view(concert("2027-02-05", "Burgos", { status: "cancelled", slug: "a-b" })));
    expect(menuOf().querySelector(".share")).not.toBeNull();
    expect(menuOf().querySelector(".directions, .add-to-calendar, .google-calendar")).toBeNull();
  });
});
