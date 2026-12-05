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
    expect(section.querySelector(".day-detail").textContent).toContain(es.noConcertsThisMonth);
    expect(section.querySelector("button[data-jump=next]")).not.toBeNull();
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
    expect(section.querySelector("[data-nav=next]").getAttribute("aria-label")).toMatch(/^Next month: \w+ 20\d\d$/);
    expect(section.querySelector("[data-nav=prev]").getAttribute("aria-label")).toMatch(/^Previous month: /);
    expect(section.querySelector(".day-detail").textContent).toContain("Choose");
  });
});

describe("calendar accessible names", () => {
  it("prev/next name the destination month", () => {
    const state = { month: { year: 2027, month: 1 } };
    mount(concerts, state);
    expect(section.querySelector("[data-nav=prev]").getAttribute("aria-label")).toBe("Mes anterior: diciembre de 2026");
    expect(section.querySelector("[data-nav=next]").getAttribute("aria-label")).toBe("Mes siguiente: febrero de 2027");
  });

  it("aria-pressed only on day buttons and aria-current on today", () => {
    const state = { month: { year: 2027, month: 2 } };
    section = renderCalendar(concerts, state, { today: "2027-02-10" });
    document.body.replaceChildren(section);
    for (const node of section.querySelectorAll("[aria-pressed]")) expect(node.tagName).toBe("BUTTON");
    const current = section.querySelectorAll("[aria-current]");
    expect(current).toHaveLength(1);
    expect(current[0].getAttribute("aria-current")).toBe("date");
    expect(current[0].textContent).toBe("10");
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

  it("BOLO-75: venue_changed and confirmed show their label and keep the tickets link", () => {
    const moved = detail({ status: "venue_changed", statusLabel: "Cambio de sala", previousVenue: "Sala Vieja" });
    expect(moved.querySelector(".status-venue_changed").textContent).toContain("Cambio de sala");
    expect(moved.querySelector(".status-venue_changed").textContent).toContain("Antes: Sala Vieja");
    expect(moved.querySelector("a.tickets:not(.secondary)")).not.toBeNull();
    expect(detail({ status: "confirmed" }).querySelector(".status-confirmed").textContent).toBe("Confirmado");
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

describe("BOLO-52: band in the detail and deselection", () => {
  const day = [
    { date: "2027-02-05", time: null, city: "Burgos", venue: "Anden", artist: "Itaca Band", bandSlug: "itaca-band" },
    { date: "2027-02-05", time: null, city: "Santiago", venue: "Sala", artist: "Ginebras", bandSlug: "ginebras" },
  ];
  const mountWith = (options, state = {}, list = day) => {
    section = renderCalendar(list, state, { today: "2026-12-03", ...options });
    document.body.replaceChildren(section);
    return state;
  };

  it("with linkBands each line has the band as a link", () => {
    mountWith({ linkBands: true });
    section.querySelector("button.has-concert").click();
    const links = [...section.querySelectorAll(".day-detail a.detail-band")];
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["/bands/itaca-band", "/bands/ginebras"]);
    expect(links.map((a) => a.textContent)).toEqual(["Itaca Band", "Ginebras"]);
    expect(links.every((a) => a.hasAttribute("data-link"))).toBe(true);
  });

  it("without linkBands there is no band link", () => {
    mountWith({});
    section.querySelector("button.has-concert").click();
    expect(section.querySelector(".day-detail a.detail-band")).toBeNull();
  });

  it("without a slug it is plain text and a malicious name is not parsed", () => {
    mountWith({ linkBands: true }, {}, [
      { date: "2027-02-05", city: "A", venue: "B", artist: "Plain Text" },
      { date: "2027-02-05", city: "C", venue: "D", artist: "<img src=x onerror=alert(1)>", bandSlug: "x" },
    ]);
    section.querySelector("button.has-concert").click();
    const detail = section.querySelector(".day-detail");
    expect(detail.textContent).toContain("Plain Text");
    expect(detail.querySelectorAll("a")).toHaveLength(1);
    expect(detail.querySelector("img")).toBeNull();
    expect(detail.querySelector("a.detail-band").textContent).toBe("<img src=x onerror=alert(1)>");
  });

  it("pressing the same day twice deselects it", () => {
    const calls = [];
    const state = mountWith({ onSelect: (d) => calls.push(d) });
    section.querySelector("button.has-concert").click();
    section.querySelector("button.has-concert").click();
    const button = section.querySelector("button.has-concert");
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(state.selectedDate).toBeNull();
    expect(section.querySelector(".day-detail").textContent).toBe(es.selectDay);
    expect(document.activeElement).toBe(button);
    expect(calls).toEqual(["2027-02-05", null]);
  });

  it("onSelect gets null when the month changes with a day selected", () => {
    const calls = [];
    mountWith({ onSelect: (d) => calls.push(d) }, {}, [...day, { date: "2027-03-05", city: "X", venue: "Y" }]);
    section.querySelector("button.has-concert").click();
    section.querySelector("[data-nav=next]").click();
    expect(calls).toEqual(["2027-02-05", null]);
  });
});

describe("BOLO-69: empty month with jump buttons", () => {
  const list = [
    { date: "2027-02-05", city: "A", venue: "V" },
    { date: "2027-11-10", city: "B", venue: "W" },
  ];
  const at = (year, month) => mount(list, { month: { year, month } });

  it("middle empty month offers prev and next with the target month", () => {
    at(2027, 5);
    const detail = section.querySelector(".day-detail");
    expect(detail.textContent).toContain(es.noConcertsThisMonth);
    const prev = detail.querySelector("button[data-jump=prev]");
    const next = detail.querySelector("button[data-jump=next]");
    expect(prev.textContent).toContain("febrero de 2027");
    expect(next.textContent).toContain("Siguiente con conciertos: noviembre de 2027");
    for (const b of [prev, next]) {
      const label = b.getAttribute("aria-label");
      if (label) expect(label.startsWith(b.textContent.replace(/[←→]/g, "").trim())).toBe(true);
    }
  });

  it("clicking jumps to the month, paints the day and focuses the nav", () => {
    at(2027, 5);
    section.querySelector("button[data-jump=next]").click();
    expect(section.querySelector(".month-title").textContent).toBe("Noviembre de 2027");
    expect(section.querySelector("button.has-concert").dataset.date).toBe("2027-11-10");
    expect(section.querySelector("[data-jump]")).toBeNull();
    expect(document.activeElement.dataset.nav).toBe("next");
  });

  it("only next before the first concert, only prev after the last", () => {
    at(2027, 1);
    expect(section.querySelector("[data-jump=prev]")).toBeNull();
    expect(section.querySelector("[data-jump=next]")).not.toBeNull();
    at(2028, 1);
    expect(section.querySelector("[data-jump=next]")).toBeNull();
    expect(section.querySelector("[data-jump=prev]")).not.toBeNull();
  });

  it("a month with concerts has no jump buttons and keeps the hint", () => {
    at(2027, 2);
    expect(section.querySelector("[data-jump]")).toBeNull();
    expect(section.querySelector(".day-detail").textContent).toBe(es.selectDay);
  });

  it("English text, and arrows still move one month", () => {
    setLanguage("en", { storage: null });
    at(2027, 5);
    expect(section.querySelector("[data-jump=next]").textContent).toContain("Next month with concerts: November 2027");
    expect(section.querySelector("[data-jump=prev]").textContent).toContain("Previous month with concerts: February 2027");
    section.querySelector("[data-nav=next]").click();
    expect(section.querySelector(".month-title").textContent).toBe("June 2027");
  });
});
