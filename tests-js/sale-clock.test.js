// @vitest-environment happy-dom
// BOLO-148: the single clock of the sale rows (fake timers: nothing waits for real time)
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import "./helpers/popover-polyfill.js";
import { initI18n, setLanguage } from "../web/src/i18n.js";
import { announcer } from "../web/src/filter-bar.js";
import { check, keyInstants, pendingRows, register, start, unregisterAll } from "../web/src/sale-clock.js";
import { renderSaleAction, renderSaleStamp, stateOf } from "../web/src/sale-view.js";
import { madridToUtcMs } from "../web/src/shared/dates.ts";

const T0 = new Date(madridToUtcMs("2026-12-10", "09:00"));
const concert = (slug, sale, extra = {}) => ({ slug, artist: `Grupo ${slug}`, bandSlug: slug, city: "Madrid", venue: "Sala", date: "2027-06-01", fullDate: "1 jun 2027", ticketUrl: "https://t.example/x", status: null, sale, ...extra });

// A row like the real one: a stamp slot and an action
function build(c) {
  return (now) => {
    const state = stateOf(c, now);
    const li = document.createElement("li");
    li.id = c.slug;
    const stamp = renderSaleStamp(state, now);
    if (stamp) li.append(stamp);
    const action = renderSaleAction(c, state, { now });
    if (action) li.append(action);
    return li;
  };
}
const host = () => document.querySelector("ul");
const add = (c) => {
  const make = build(c);
  const li = make(new Date());
  host().append(li);
  register(li, { concert: c, build: make });
  return li;
};
const row = (slug) => document.getElementById(slug);

beforeAll(async () => {
  await initI18n("es");
});
beforeEach(async () => {
  await setLanguage("es", { storage: null });
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  document.body.replaceChildren(document.createElement("ul"));
  announcer().textContent = "";
  unregisterAll();
});
afterEach(() => {
  unregisterAll();
  vi.useRealTimers();
});

describe("sale-clock", () => {
  it("changes by itself when the sale opens: on_sale_soon -> on_sale", () => {
    add(concert("a", { on_sale_at: "2026-12-10T10:00" }));
    start();
    expect(row("a").textContent).toContain("A la venta hoy a las 10:00");
    expect(row("a").querySelector("button.remind")).not.toBeNull();
    vi.advanceTimersByTime(59 * 60 * 1000); // 09:59: still the same
    expect(row("a").textContent).toContain("A la venta hoy a las 10:00");
    vi.advanceTimersByTime(2 * 60 * 1000); // 10:01
    expect(row("a").textContent).not.toContain("A la venta hoy");
    expect(row("a").querySelector("a.tickets").textContent).toBe("Entradas");
    expect(row("a").querySelector("button.remind")).toBeNull();
  });

  it("exactly one pending timer, and none after unregisterAll (no leak)", () => {
    add(concert("a", { on_sale_at: "2026-12-10T10:00" }));
    add(concert("b", { on_sale_at: "2026-12-10T12:00" }));
    add(concert("c", { on_sale_at: "2026-12-11T12:00" }));
    start();
    start(); // arming twice must not stack timers
    expect(vi.getTimerCount()).toBe(1);
    unregisterAll();
    expect(vi.getTimerCount()).toBe(0);
    expect(pendingRows()).toBe(0);
  });

  it("repainting a list (unregisterAll + register) never leaves more than one timer", () => {
    for (let i = 0; i < 5; i += 1) {
      unregisterAll();
      add(concert("a", { on_sale_at: "2026-12-10T10:00" }));
      start();
    }
    expect(vi.getTimerCount()).toBe(1);
  });

  it("one aggregated announcement for several rows at the same instant, in #filter-announcer, none on the first paint", () => {
    add(concert("a", { on_sale_at: "2026-12-10T10:00" }));
    add(concert("b", { on_sale_at: "2026-12-10T10:00" }));
    add(concert("c", { on_sale_at: "2026-12-10T10:00" }));
    start();
    expect(announcer().textContent).toBe("");
    const spy = vi.fn();
    new MutationObserver(spy).observe(announcer(), { childList: true, characterData: true, subtree: true });
    vi.advanceTimersByTime(2 * 60 * 60 * 1000);
    expect(announcer().textContent).toBe("3 conciertos cambian de estado de venta");
    expect(announcer().getAttribute("role")).toBe("status");
    expect(document.querySelectorAll("[aria-live]")).toHaveLength(0);
  });

  it("a single row announces in the singular", () => {
    add(concert("a", { on_sale_at: "2026-12-10T10:00" }));
    start();
    vi.advanceTimersByTime(2 * 60 * 60 * 1000);
    expect(announcer().textContent).toBe("1 concierto cambia de estado de venta");
  });

  it("a row that ends up without a stamp is still repainted (the stamp is not left stale)", () => {
    // Presale open until 10:00, the general sale was already open: it ends as a plain on_sale row (no stamp)
    add(concert("a", { presales: [{ starts_at: "2026-12-10T08:00", ends_at: "2026-12-10T10:00", url: "https://pre.example/p" }] }, { date: "2027-06-01" }));
    start();
    expect(row("a").querySelector(".sale-stamp").textContent).toContain("Preventa abierta");
    vi.advanceTimersByTime(2 * 60 * 60 * 1000);
    expect(row("a").querySelector(".sale-stamp")).toBeNull();
    expect(row("a").querySelector("a.tickets").getAttribute("href")).toBe("https://t.example/x");
    expect(vi.getTimerCount()).toBe(0); // nothing else to wait for
  });

  it("a row that had NO stamp is repainted when it gains one (the empty case of the previous attempt)", () => {
    // General sale already open (plain row, no stamp) and a presale that starts at 10:00: at 10:00 a stamp appears
    const li = add(concert("a", { on_sale_at: "2026-12-01T10:00", presales: [{ starts_at: "2026-12-10T10:00", ends_at: "2026-12-10T12:00", url: "https://pre.example/p" }] }));
    start();
    expect(li.querySelector(".sale-stamp")).toBeNull();
    vi.advanceTimersByTime(61 * 60 * 1000);
    expect(row("a").querySelector(".sale-stamp").textContent).toContain("Preventa abierta");
    expect(li.isConnected).toBe(false);
  });

  it("drops rows that left the document and sets no timer for them", () => {
    const li = add(concert("a", { on_sale_at: "2026-12-10T10:00" }));
    start();
    li.remove();
    vi.advanceTimersByTime(2 * 60 * 60 * 1000);
    expect(pendingRows()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    expect(announcer().textContent).toBe("");
  });

  it("coming back to the tab re-checks the rows", () => {
    add(concert("a", { on_sale_at: "2026-12-10T10:00" }));
    start();
    vi.setSystemTime(new Date(madridToUtcMs("2026-12-10", "10:30"))); // the tab slept: the timer did not run
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(row("a").querySelector("a.tickets")).not.toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("a far away instant is capped at the setTimeout maximum and re-armed", () => {
    add(concert("a", { on_sale_at: "2027-05-01T10:00" }, { date: "2027-06-01" }));
    start();
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(2 ** 31 - 1);
    expect(vi.getTimerCount()).toBe(1); // woke up, nothing changed and it armed again
    expect(announcer().textContent).toBe("");
  });

  it("without key instants (no sale data) it arms no timer", () => {
    add(concert("a", undefined));
    start();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("check() with nothing changed does not announce", () => {
    add(concert("a", { on_sale_at: "2026-12-10T10:00" }));
    start();
    check();
    expect(announcer().textContent).toBe("");
    expect(vi.getTimerCount()).toBe(1);
  });
});

describe("keyInstants", () => {
  it("includes the steps, the 24 h boundary and midnight of the opening day", () => {
    const state = stateOf(concert("a", { on_sale_at: "2026-12-12T10:00" }), T0);
    const open = madridToUtcMs("2026-12-12", "10:00");
    expect(keyInstants(state)).toEqual(expect.arrayContaining([open, open - 86_400_000, madridToUtcMs("2026-12-12", "00:00")]));
  });
});

describe("focus, announcement, DST and language", () => {
  it("keeps the focus on the equivalent control when the focused row is repainted", () => {
    add(concert("a", { on_sale_at: "2026-12-10T10:00" }));
    start();
    const button = row("a").querySelector("button.remind");
    button.id = "ctl";
    row("a").querySelector("button.remind").focus();
    expect(document.activeElement).toBe(button);
    vi.advanceTimersByTime(61 * 60 * 1000);
    expect(row("a").querySelector("button.remind")).toBeNull(); // the sale opened: now it is a link
    expect(row("a").contains(document.activeElement)).toBe(true); // the focus did not fall to <body>
    expect(document.activeElement).not.toBe(document.body);
  });

  it("focus goes to the same control when the row keeps it", () => {
    add(concert("a", { on_sale_at: "2027-05-01T10:00", presales: [{ starts_at: "2026-12-10T10:00", ends_at: "2026-12-10T12:00", url: "https://pre.example/p" }] }));
    start();
    const remind = row("a").querySelector("button.remind");
    remind?.focus();
    vi.advanceTimersByTime(61 * 60 * 1000);
    expect(document.activeElement).not.toBe(document.body);
    expect(row("a").contains(document.activeElement)).toBe(true);
  });

  it("repeats the announcement when the text is the same as the previous one", async () => {
    add(concert("a", { on_sale_at: "2026-12-10T10:00" }));
    announcer().textContent = "1 concierto cambia de estado de venta";
    start();
    vi.advanceTimersByTime(61 * 60 * 1000);
    expect(announcer().textContent).toBe(""); // cleared first, so the screen reader sees a change
    await Promise.resolve();
    expect(announcer().textContent).toBe("1 concierto cambia de estado de venta");
  });

  it("a registered block with its own probe (featured card, strip) is rebuilt by the same single timer", () => {
    const make = () => {
      const node = document.createElement("section");
      node.id = "block";
      node.textContent = Date.now() >= madridToUtcMs("2026-12-10", "10:00") ? "after" : "before";
      return node;
    };
    const node = make();
    host().append(node);
    register(node, { build: make, probe: (now) => ({ signature: now.getTime() >= madridToUtcMs("2026-12-10", "10:00") ? "b" : "a", kind: "strip", action: "", instants: [madridToUtcMs("2026-12-10", "10:00")] }) });
    add(concert("r", { on_sale_at: "2026-12-10T10:00" }));
    start();
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(61 * 60 * 1000);
    expect(document.getElementById("block").textContent).toBe("after");
    expect(announcer().textContent).toBe("1 concierto cambia de estado de venta"); // only the row counts: one aggregated message
    unregisterAll();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("DST: midnight of the opening day is Madrid midnight on the day the clocks go back (25 Oct 2026)", () => {
    const state = stateOf(concert("a", { on_sale_at: "2026-10-25T10:00" }, { date: "2027-06-01" }), new Date(madridToUtcMs("2026-10-20", "09:00")));
    const instants = keyInstants(state);
    expect(instants).toContain(Date.UTC(2026, 9, 24, 22, 0)); // 00:00 CEST (+02:00)
    expect(instants).toContain(Date.UTC(2026, 9, 25, 9, 0)); // 10:00 CET (+01:00)
    expect(instants).toContain(Date.UTC(2026, 9, 24, 9, 0)); // 24 h before: 11:00 CEST, not "10:00 of the day before"
  });

  it("DST: spring forward (29 Mar 2026) gives 00:00 CET and 10:00 CEST", () => {
    const state = stateOf(concert("a", { on_sale_at: "2026-03-29T10:00" }, { date: "2027-06-01" }), new Date(madridToUtcMs("2026-03-20", "09:00")));
    const instants = keyInstants(state);
    expect(instants).toContain(Date.UTC(2026, 2, 28, 23, 0));
    expect(instants).toContain(Date.UTC(2026, 2, 29, 8, 0));
  });

  it("changing the language with the clock active: the next repaint speaks the new language and keeps ONE timer", async () => {
    add(concert("a", { on_sale_at: "2026-12-10T10:00" }));
    start();
    await setLanguage("en", { storage: null });
    check(); // the language change makes the signature differ only if texts differ; the row must not break
    vi.advanceTimersByTime(61 * 60 * 1000);
    expect(row("a").querySelector("a.tickets").textContent).toBe("Tickets");
    expect(vi.getTimerCount()).toBe(0);
    expect(announcer().textContent).toBe("1 concert changes its sale status");
  });
});
