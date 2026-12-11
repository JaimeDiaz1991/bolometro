// @vitest-environment happy-dom
// BOLO-148: the poster row and the concert page with the sale state (stamp, main action, single clock)
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import "./helpers/popover-polyfill.js";
import { initI18n, setLanguage } from "../web/src/i18n.js";
import { renderConcertCard, renderList } from "../web/src/render.js";
import { announcer } from "../web/src/filter-bar.js";
import { unregisterAll } from "../web/src/sale-clock.js";
import { madridToUtcMs } from "../web/src/shared/dates.ts";

const T0 = new Date(madridToUtcMs("2026-12-10", "09:00"));
let n = 0;
// Distinct date and city per concert (otherwise they collapse into one), shape of the view model
const concert = (changes = {}) => {
  n += 1;
  const day = String((n % 27) + 1).padStart(2, "0");
  return { date: `2027-06-${day}`, fullDate: `${day} jun 2027`, dateParts: { day, month: "jun", weekday: "sab" }, isNext: false, daysLeft: null,
    timeInfo: "21:00", when: "21:00", time: "21:00", timePending: false, city: `Ciudad ${n}`, venue: `Sala ${n}`, ticketUrl: "https://t.example/x",
    artist: `Grupo ${n}`, bandSlug: `g${n}`, band: { name: `Grupo ${n}`, slug: `g${n}` }, slug: `g${n}-2027-06-${day}`, price: null, status: null, history: [], ...changes };
};
const view = (...concerts) => ({ updated: "2026-12-02", sources: [], artist: "", concerts });
let container;
const paint = (...concerts) => renderList(container, view(...concerts), {}, { linkBands: true });

beforeAll(async () => {
  await initI18n("es");
});
beforeEach(async () => {
  await setLanguage("es", { storage: null });
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  document.body.innerHTML = "";
  container = document.createElement("div");
  document.body.append(container);
  unregisterAll();
});
afterEach(() => {
  unregisterAll();
  vi.useRealTimers();
});

describe("row with the sale state", () => {
  it("on sale soon: stamp next to the date info, 'Remind me' as the main action and only once in the menu (narrow)", () => {
    paint(concert({ sale: { on_sale_at: "2026-12-10T18:00" } }));
    const li = container.querySelector("li.concert");
    expect(li.querySelector(".labels .sale-stamp").textContent).toBe("A la venta hoy a las 18:00");
    expect(li.querySelector(".row-actions button.remind").textContent).toBe("Av\u00edsame");
    const menuReminds = li.querySelectorAll(".actions-menu button.remind");
    expect(menuReminds).toHaveLength(1);
    expect(menuReminds[0].classList.contains("menu-only-narrow")).toBe(true);
    expect(li.querySelectorAll("[id]").length).toBe(new Set([...li.querySelectorAll("[id]")].map((x) => x.id)).size); // no repeated ids
    expect(li.querySelector("[style], .sale-stamp [aria-live], .sale-stamp[aria-live]")).toBeNull(); // the stamp is never a live region
  });

  it("on sale: no stamp (nothing to add), a single a.tickets and its copy in the menu", () => {
    paint(concert());
    const li = container.querySelector("li.concert");
    expect(li.querySelector(".sale-stamp")).toBeNull();
    expect(li.querySelectorAll("a.tickets")).toHaveLength(1);
    expect(li.querySelectorAll("a.menu-tickets")).toHaveLength(1);
  });

  it("presale and registration are the main action", () => {
    paint(concert({ sale: { presales: [{ starts_at: "2026-12-09T10:00", ends_at: "2026-12-11T10:00", url: "https://pre.example/p" }] } }));
    const link = container.querySelector(".row-actions a.tickets");
    expect(link.textContent).toBe("Preventa");
    expect(link.getAttribute("href")).toBe("https://pre.example/p");
  });

  it("sold out with official resale: secondary resale link and no seller link; the status label says it", () => {
    paint(concert({ status: "sold_out", sale: { resale: { url: "https://reventa.example/o" } } }));
    const li = container.querySelector("li.concert");
    expect(li.querySelectorAll(".sale-stamp")).toHaveLength(0);
    expect(li.querySelector(".status").textContent).toBe("Agotado");
    const hrefs = [...li.querySelectorAll("a[href^='http']")].map((a) => a.getAttribute("href"));
    expect(hrefs).not.toContain("https://t.example/x");
    expect(li.querySelector("a.tickets.secondary").getAttribute("href")).toBe("https://reventa.example/o");
  });

  it("with no data at all the row looks like before: no stamp", () => {
    paint(concert({ ticketUrl: null }));
    expect(container.querySelector(".sale-stamp")).toBeNull();
  });
});

describe("clock of the list", () => {
  it("the row changes by itself, the announcement is one and aggregated, and there is a single timer", () => {
    paint(concert({ sale: { on_sale_at: "2026-12-10T10:00" } }), concert({ sale: { on_sale_at: "2026-12-10T10:00" } }), concert());
    expect(container.querySelectorAll(".sale-stamp")).toHaveLength(2);
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(61 * 60 * 1000);
    expect(container.querySelectorAll(".sale-stamp")).toHaveLength(0);
    expect(container.querySelectorAll(".row-actions a.tickets")).toHaveLength(3);
    expect(container.querySelectorAll("li.concert")).toHaveLength(3);
    expect(announcer().textContent).toBe("2 conciertos cambian de estado de venta");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("repainting the list (a filter, the language) leaves one timer, not one per paint", () => {
    const data = [concert({ sale: { on_sale_at: "2026-12-10T10:00" } }), concert({ sale: { on_sale_at: "2026-12-11T10:00" } })];
    const state = {};
    for (let i = 0; i < 4; i += 1) renderList(container, view(...data), state, { linkBands: true });
    expect(vi.getTimerCount()).toBe(1);
  });

  it("the concert page also registers its row and leaves no timer from the list", () => {
    paint(concert({ sale: { on_sale_at: "2026-12-10T10:00" } }));
    expect(vi.getTimerCount()).toBe(1);
    renderConcertCard(container, concert());
    expect(vi.getTimerCount()).toBe(0);
    expect(container.querySelector("a.tickets")).not.toBeNull();
  });
});

describe("featured card and strip on the clock (BOLO-148)", () => {
  it("when the sale opens with the page open, the featured card and the strip repaint by themselves", () => {
    const c = concert({ isNext: true, daysTo: 100, sale: { on_sale_at: "2026-12-10T10:00" } });
    renderList(container, view(c, concert()), {}, { linkBands: true, featured: true });
    const featured = () => container.querySelector("section.featured");
    expect(featured().querySelector("button.remind")).not.toBeNull();
    expect(container.querySelector(".ticket-strip")).not.toBeNull();
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(61 * 60 * 1000);
    expect(featured().querySelector("button.remind")).toBeNull();
    expect(featured().querySelector("a.tickets")).not.toBeNull();
    expect(container.querySelector(".ticket-strip")).toBeNull(); // nothing left to buy-soon
    expect(vi.getTimerCount()).toBe(0);
    expect(announcer().textContent).toMatch(/cambia/);
  });

  it("repainting the list does not leak timers", () => {
    const c = concert({ isNext: true, daysTo: 100, sale: { on_sale_at: "2026-12-10T10:00" } });
    for (let i = 0; i < 3; i += 1) renderList(container, view(c, concert()), {}, { linkBands: true, featured: true });
    expect(vi.getTimerCount()).toBe(1);
  });
});
