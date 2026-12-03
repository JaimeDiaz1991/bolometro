// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { renderCalendar } from "../web/src/calendar-render.js";
import { setLanguage } from "../web/src/i18n.js";
import es from "../web/src/locales/es.json";

const concerts = [
  { date: "2027-01-15", time: "21:00", city: "Bilbao", venue: "Stage Live", ticketUrl: "https://entradas.example/x" },
  { date: "2027-01-15", time: null, city: "Madrid", venue: "Sala Mon", ticketUrl: null },
  { date: "2027-02-05", time: null, city: "Burgos", venue: "Anden", ticketUrl: "http://insegura.example" },
  { date: "2027-12-20", time: null, city: "Vigo", venue: "Sala", ticketUrl: null },
];

let section;
function mount(list = concerts, state = {}) {
  section = renderCalendar(list, state, { today: "2026-12-03" });
  document.body.replaceChildren(section);
  return state;
}

beforeEach(() => setLanguage("es", { storage: null }));

describe("renderCalendar", () => {
  it("starts at the month of the next concert, with a grid and headers", () => {
    mount();
    expect(section.querySelector("table")).not.toBeNull();
    expect(section.querySelector("[role=grid]")).toBeNull();
    expect(section.querySelectorAll("th[scope=col]")).toHaveLength(7);
    expect(section.querySelector(".month-title").textContent).toContain("2027");
    expect(section.querySelector(".month-title").getAttribute("aria-live")).toBe("polite");
  });

  it("days with concerts are buttons and the rest are not", () => {
    mount();
    const buttons = [...section.querySelectorAll("button.has-concert")];
    expect(buttons.map((b) => b.dataset.date)).toEqual(["2027-01-15"]);
    expect(buttons[0].getAttribute("aria-label")).toContain("2");
    expect(section.querySelectorAll("td button")).toHaveLength(1);
    expect(section.querySelectorAll("td").length).toBeGreaterThan(28);
  });

  it("shows a hint without selection", () => {
    mount();
    expect(section.querySelector(".day-detail").textContent).toBe(es.selectDay);
  });

  it("click shows city, venue, time and tickets, and sets aria-pressed", () => {
    const state = mount();
    section.querySelector("button.has-concert").click();
    const detail = section.querySelector(".day-detail");
    expect(detail.textContent).toContain("Bilbao");
    expect(detail.textContent).toContain("Stage Live");
    expect(detail.textContent).toContain("21:00");
    expect(detail.textContent).toContain("Madrid");
    const links = detail.querySelectorAll("a");
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute("href")).toBe("https://entradas.example/x");
    expect(links[0].getAttribute("rel")).toBe("noopener noreferrer");
    const button = section.querySelector("button.has-concert");
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement).toBe(button);
    expect(state.selectedDate).toBe("2027-01-15");
  });

  it("Enter on a button works through the native click", () => {
    mount();
    const button = section.querySelector("button.has-concert");
    button.focus();
    button.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    button.click(); // browsers turn Enter/Space on a <button> into a click
    expect(section.querySelector(".day-detail").textContent).toContain("Bilbao");
  });

  it("previous/next change the month and the year boundary works", () => {
    mount();
    const title = () => section.querySelector(".month-title").textContent;
    const first = title();
    section.querySelector("[data-nav=next]").click();
    expect(title()).not.toBe(first);
    expect(section.querySelector("button.has-concert").dataset.date).toBe("2027-02-05");
    section.querySelector("[data-nav=prev]").click();
    section.querySelector("[data-nav=prev]").click();
    expect(title()).toContain("2026");
    expect(section.querySelector(".day-detail").textContent).toBe(es.noConcertsThisMonth);
    expect(document.activeElement.dataset.nav).toBe("prev");
  });

  it("deselects the day when leaving its month", () => {
    const state = mount();
    section.querySelector("button.has-concert").click();
    section.querySelector("[data-nav=next]").click();
    expect(state.selectedDate).toBeNull();
    expect(section.querySelector("[aria-pressed=true]")).toBeNull();
  });

  it("marks today with aria-current", () => {
    const state = { month: { year: 2026, month: 12 } };
    mount(concerts, state);
    const current = section.querySelector("[aria-current=date]");
    expect(current.textContent).toBe("3");
  });

  it("days of another month with concerts are inert spans, not buttons", () => {
    // 2027-01-01 is a Friday: December 2026 shows it as an outside cell; 2026-12-31 too, seen from January
    const list = [
      { date: "2027-01-01", time: null, city: "A", venue: "V", ticketUrl: null },
      { date: "2026-12-31", time: null, city: "B", venue: "V", ticketUrl: null },
    ];
    for (const month of [{ year: 2026, month: 12 }, { year: 2027, month: 1 }]) {
      mount(list, { month });
      const outside = [...section.querySelectorAll("td.outside")];
      expect(outside.length).toBeGreaterThan(0);
      for (const td of outside) {
        expect(td.querySelector("button")).toBeNull();
        expect(td.querySelector(".has-concert")).toBeNull();
        expect(td.querySelector("span.day")).not.toBeNull();
      }
    }
  });

  it("keeps the aria-live nodes between repaints", () => {
    mount();
    const title = section.querySelector(".month-title");
    const detail = section.querySelector(".day-detail");
    section.querySelector("button.has-concert").click();
    section.querySelector("[data-nav=next]").click();
    expect(section.querySelector(".month-title")).toBe(title);
    expect(section.querySelector(".day-detail")).toBe(detail);
    expect(title.textContent).toContain("2027");
  });

  it("malicious city/venue stay as text", () => {
    mount([{ date: "2027-01-15", time: null, city: "<img src=x onerror=alert(1)>", venue: "<b>v</b>",
      ticketUrl: null }]);
    section.querySelector("button.has-concert").click();
    expect(section.querySelector("img")).toBeNull();
    expect(section.querySelector("b")).toBeNull();
    expect(section.querySelector(".day-detail").textContent).toContain("<img src=x onerror=alert(1)>");
  });

  it("http ticket urls generate no link", () => {
    const state = { month: { year: 2027, month: 2 } };
    mount(concerts, state);
    section.querySelector("button.has-concert").click();
    expect(section.querySelectorAll(".day-detail a")).toHaveLength(0);
  });

  it("repaints in English after a language change", () => {
    const state = mount();
    setLanguage("en", { storage: null });
    mount(concerts, state);
    expect(section.querySelector("[data-nav=next]").getAttribute("aria-label")).toBe("Next month");
    expect(section.querySelector(".day-detail").textContent).toContain("Choose");
  });
});

describe("concert states in the day detail", () => {
  const detail = (changes) => {
    const state = { selectedDate: "2027-01-15" };
    mount([{ date: "2027-01-15", time: null, city: "Bilbao", venue: "Sala", ticketUrl: "https://entradas.example/x", ...changes }], state);
    return section.querySelector(".detail-item");
  };

  it("cancelled/postponed: label and no tickets link", () => {
    expect(detail({ status: "cancelled" }).querySelector(".status-cancelled").textContent).toBe("Cancelado");
    expect(detail({ status: "cancelled" }).querySelector("a.tickets")).toBeNull();
    expect(detail({ status: "postponed" }).querySelector("a.tickets")).toBeNull();
  });

  it("sold_out: secondary link; free: label and normal link; none: unchanged", () => {
    const sold = detail({ status: "sold_out" });
    expect(sold.querySelector(".status-sold_out").textContent).toBe("Agotado");
    expect(sold.querySelector("a.tickets.secondary").textContent).toBe("Entradas agotadas");
    const free = detail({ status: "free" });
    expect(free.querySelector(".status-free").textContent).toBe("Gratis");
    expect(free.querySelector("a.tickets:not(.secondary)")).not.toBeNull();
    const none = detail({});
    expect(none.querySelector(".status")).toBeNull();
    expect(none.querySelector("a.tickets").textContent).toBe("Entradas");
  });
});
