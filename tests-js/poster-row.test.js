// @vitest-environment happy-dom
// BOLO-108: poster row, h2 month heading, row number and die-cut price
import { beforeEach, describe, expect, it } from "vitest";
import { renderList } from "../web/src/render.js";
import { setLanguage } from "../web/src/i18n.js";
import { priceShort, rowNumber } from "../web/src/view.js";
import { readFileSync } from "node:fs";

function concert(date, changes = {}) {
  return { date, fullDate: `saturday, ${date}`, dateParts: { day: "5", month: "feb", weekday: "sat" }, isNext: false, daysLeft: null,
    timeInfo: "21:00", when: date, time: "21:00", timePending: false, city: "Burgos", venue: "Sala", ticketUrl: null,
    artist: "Itaca Band", bandSlug: "itaca", slug: "itaca-burgos", price: null, status: null, ...changes };
}
const view = (...concerts) => ({ updated: "2026-12-02", sources: [], artist: "", concerts });
let container;
const row = () => container.querySelector("li.concert");
beforeEach(() => {
  setLanguage("es", { storage: null });
  document.body.innerHTML = "";
  container = document.createElement("div");
  document.body.append(container);
});
const paint = (c, linkBands = true) => renderList(container, view(c), {}, { linkBands });

describe("view helpers", () => {
  it("rowNumber pads to 2 digits", () => {
    expect(rowNumber(7)).toBe("07");
    expect(rowNumber(12)).toBe("12");
  });
  it("priceShort: price, to be confirmed, or nothing when free", () => {
    expect(priceShort({ price: { text: "Desde 44 €" } })).toBe("Desde 44 €");
    expect(priceShort({ price: null })).toBe("Precio por confirmar");
    expect(priceShort({ price: null, status: "free" })).toBeNull();
  });
});

describe("poster row", () => {
  it("structure: date, details, actions and fixed area with heart and menu", () => {
    paint(concert("2027-02-05", { price: { text: "Desde 44 €" }, ticketUrl: "https://t.example/x" }));
    const children = [...row().children].map((n) => n.className.split(" ")[0]);
    expect(children).toEqual(["date-block", "details", "row-actions", "row-fixed"]);
    expect(row().querySelector(".row-no").textContent).toBe("N\u00ba 01");
    expect(row().querySelector("h3.band a").textContent).toBe("Itaca Band");
    expect(row().querySelector(".row-fixed button.fav").getAttribute("aria-pressed")).toBe("false");
    expect(row().querySelector(".row-fixed button.more-actions")).not.toBeNull();
    expect(row().querySelector(".price-die").textContent).toBe("Desde 44 €");
    expect(row().querySelector(".details .price-short").textContent).toBe("Desde 44 €");
  });

  it('no price: dashed die-cut with price to be confirmed', () => {
    paint(concert("2027-02-05"));
    expect(row().querySelector(".price-die.price-pending").textContent).toBe("Precio por confirmar");
  });

  it("tickets is the primary action and also in the menu (mobile only)", () => {
    paint(concert("2027-02-05", { ticketUrl: "https://t.example/x" }));
    expect(row().querySelector(".row-actions a.tickets")).not.toBeNull();
    expect(row().querySelector(".actions-menu a.menu-only-narrow").getAttribute("href")).toBe("https://t.example/x");
  });

  it("without tickets the concert page is the primary action", () => {
    paint(concert("2027-02-05"));
    expect(row().querySelector(".row-actions a.concert-link")).not.toBeNull();
    expect(row().querySelector(".actions-menu a.menu-page.menu-only-narrow")).not.toBeNull();
  });

  it("cancelled: no price nor die-cut", () => {
    paint(concert("2027-02-05", { status: "cancelled", statusLabel: "Cancelado" }));
    expect(row().classList.contains("concert--off")).toBe(true);
    expect(row().querySelector(".price-die, .price-short")).toBeNull();
  });

  it("time to be confirmed and accessible names with the full date", () => {
    paint(concert("2027-02-05", { timePending: true, timeInfo: "Hora por confirmar" }));
    expect(row().querySelector(".time-pending")).not.toBeNull();
    expect(row().querySelector("button.more-actions").getAttribute("aria-label")).toContain("saturday, 2027-02-05");
    expect(row().querySelector("button.more-actions").getAttribute("aria-label")).toContain("Itaca Band");
    expect(row().querySelector("a.concert-link").getAttribute("aria-label")).toContain("Burgos");
  });

  it("the month heading is an h2 with year and count, no aria-hidden", () => {
    paint(concert("2027-02-05"));
    const h = container.querySelector("h2.month-heading");
    expect(h.querySelector(".month-year").textContent).toBe("2027");
    expect(h.querySelector(".month-count").textContent).toBe("01 fecha");
    expect(h.querySelector("[aria-hidden]")).toBeNull();
  });

  it("render.js uses no innerHTML nor inline styles", () => {
    const src = readFileSync("web/src/render.js", "utf8");
    expect(src).not.toMatch(/\.innerHTML\s*=|setAttribute\("style"/);
  });
});
