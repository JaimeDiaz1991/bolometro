// @vitest-environment happy-dom
// BOLO-148: the stamp and the main action of a row, one case per kind of saleState (es and en)
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import "./helpers/popover-polyfill.js";
import { initI18n, setLanguage } from "../web/src/i18n.js";
import { renderSaleAction, renderSaleStamp, stateOf } from "../web/src/sale-view.js";
import { madridToUtcMs } from "../web/src/shared/dates.ts";

const NOW = new Date(madridToUtcMs("2026-12-10", "12:00"));
const SELLER = "https://tickets.example/x";
const base = { slug: "g-madrid", artist: "Grupo", bandSlug: "g", city: "Madrid", venue: "Sala", date: "2027-06-01", fullDate: "1 jun 2027", ticketUrl: SELLER, status: null };
const withSale = (sale, extra = {}) => ({ ...base, sale, ...extra });
const back = (on) => ({ history: [{ on, change: "status", from: "sold_out", to: null }] });

// [kind, concert, stamp (es), action text (es) or null, href or null]
const CASES = [
  ["cancelled", { ...base, status: "cancelled" }, "Cancelado", null, null],
  ["postponed", { ...base, status: "postponed" }, "Aplazado", null, null],
  ["back_on_sale", { ...base, ...back("2026-12-09") }, "Vuelven a salir entradas", "Entradas", SELLER],
  ["sold_out", { ...base, status: "sold_out" }, "Agotado", "Entradas agotadas", null],
  ["sold_out", withSale({ resale: { url: "https://reventa.example/o" } }, { status: "sold_out" }), "Agotado", "Reventa oficial", "https://reventa.example/o"],
  ["presale_open", withSale({ presales: [{ starts_at: "2026-12-10T10:00", ends_at: "2026-12-11T10:00", url: "https://pre.example/p" }] }), "Preventa abierta hasta", "Preventa", "https://pre.example/p"],
  ["presale_open", withSale({ presales: [{ starts_at: "2026-12-10T10:00", code_required: true }] }), "Preventa abierta", "Preventa", SELLER],
  ["registration_open", withSale({ presales: [{ starts_at: "2027-01-10T10:00", registration_ends_at: "2026-12-12T22:00", registration_url: "https://r.example/i" }] }), "Inscr\u00edbete", "Inscribirme", "https://r.example/i"],
  ["registration_open", withSale({ presales: [{ starts_at: "2027-01-10T10:00", registration_ends_at: "2026-12-12T22:00" }] }), "Inscr\u00edbete", "Av\u00edsame", null],
  ["on_sale_soon", withSale({ on_sale_at: "2026-12-10T18:00" }), "A la venta hoy a las 18:00", "Av\u00edsame", null],
  ["on_sale_soon", withSale({ on_sale_at: "2026-12-11T10:00" }), "A la venta ma\u00f1ana a las 10:00", "Av\u00edsame", null],
  ["on_sale_soon", withSale({ on_sale_at: "2026-12-20T10:00" }), "A la venta", "Av\u00edsame", null],
  ["limited", { ...base, ticketCheck: { state: "ok", availability: "limited", checked_on: "2026-12-09" } }, "\u00daltimas entradas", "Entradas", SELLER],
  ["on_sale", base, null, "Entradas", SELLER],
  ["free", { ...base, status: "free" }, "Gratis", "Entradas", SELLER],
  ["door_only", { ...base, ticketUrl: null, ticketNote: "door_only" }, "taquilla", null, null],
  ["unknown", { ...base, ticketUrl: null }, null, null, null],
];

beforeAll(async () => {
  await initI18n("es");
});
afterEach(() => vi.useRealTimers());
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] }); // fixed "today": the fixture does not depend on the real clock
  vi.setSystemTime(NOW);
  await setLanguage("es", { storage: null });
});

describe("renderSaleStamp and renderSaleAction by kind", () => {
  it.each(CASES)("%s", (kind, concert, stamp, action, href) => {
    const state = stateOf(concert, NOW);
    expect(state.kind).toBe(kind);
    const node = renderSaleStamp(state, NOW);
    if (stamp === null) expect(node).toBeNull();
    else {
      expect(node.textContent.toLowerCase()).toContain(stamp.toLowerCase());
      expect(node.matches("[aria-live], [role=status]")).toBe(false);
      expect(node.querySelector("[aria-live],[style]")).toBeNull();
      expect(node.getAttribute("title")).toBe(node.textContent); // one truncated line: the full text is also in the title
    }
    const act = renderSaleAction(concert, state, { now: NOW, anchor: "a" });
    if (action === null) return expect(act).toBeNull();
    expect(act.textContent).toBe(action);
    // WCAG 2.5.3: the accessible name starts with the visible text and names band, place and date
    const name = act.getAttribute("aria-label");
    if (name) {
      expect(name.startsWith(action)).toBe(true);
      expect(name).toContain("Grupo");
      expect(name).toContain("Sala, Madrid"); // group, venue, city and date, also for "Remind me" (WCAG 2.5.3)
      expect(name).toContain("1 jun 2027");
    }
    expect(act.getAttribute("style")).toBeNull();
    if (href) {
      expect(act.tagName).toBe("A");
      expect(act.getAttribute("href")).toBe(href);
      expect(act.getAttribute("rel")).toBe("noopener noreferrer");
      expect(act.getAttribute("target")).toBe("_blank");
    } else if (action === "Av\u00edsame") expect(act.tagName).toBe("BUTTON");
    else expect(act.tagName).toBe("SPAN"); // sold out without resale: text, no link
  });

  it("in English", async () => {
    await setLanguage("en", { storage: null });
    const concert = withSale({ on_sale_at: "2026-12-11T10:00" });
    expect(renderSaleStamp(stateOf(concert, NOW), NOW).textContent).toBe("On sale tomorrow at 10:00");
    expect(renderSaleAction(concert, stateOf(concert, NOW), { now: NOW }).textContent).toBe("Remind me");
    const buy = renderSaleAction(base, stateOf(base, NOW), { now: NOW });
    expect(buy.textContent).toBe("Tickets");
    expect(buy.getAttribute("aria-label").startsWith("Tickets")).toBe(true);
  });

  it("the stamp and the status label do not repeat each other when the row already shows the status", () => {
    for (const status of ["cancelled", "postponed", "sold_out", "free"]) {
      const concert = { ...base, status };
      expect(renderSaleStamp(stateOf(concert, NOW), NOW, { statusShown: true })).toBeNull();
    }
  });

  it("new and extra-date badges are text", () => {
    const fresh = { ...base, announcedOn: "2026-12-08" };
    expect(renderSaleStamp(stateOf(fresh, NOW), NOW).querySelector(".sale-badge").textContent).toBe("Nuevo");
    const extra = [{ ...base, slug: "old", status: "sold_out", bandSlug: "g" }];
    const siblings = extra.map((c) => ({ slug: c.slug, date: c.date, city: c.city, status: c.status, band: { slug: "g" } }));
    const withExtra = { ...fresh, band: { slug: "g" } };
    expect(renderSaleStamp(stateOf(withExtra, NOW, siblings), NOW).querySelector(".sale-badge").textContent).toBe("Nueva fecha");
  });

  it("buy shows the amount only with withPrice and when there is one", () => {
    const priced = { ...base, price: { text: "Desde 18 €" } };
    const state = stateOf(priced, NOW);
    expect(renderSaleAction(priced, state, { now: NOW }).textContent).toBe("Entradas");
    expect(renderSaleAction(priced, state, { now: NOW, withPrice: true }).textContent).toBe("Entradas · Desde 18 €");
    expect(renderSaleAction(base, stateOf(base, NOW), { now: NOW, withPrice: true }).textContent).toBe("Entradas");
  });

  it("an unofficial resale link is never produced: only state.resale.url (https)", () => {
    const concert = withSale({ resale: { url: "http://insegura.example/r" } }, { status: "sold_out", ticketUrl: null });
    const act = renderSaleAction(concert, stateOf(concert, NOW), { now: NOW });
    expect(act.tagName).toBe("SPAN");
    expect(act.getAttribute("href")).toBeNull();
  });

  it("remind opens the reminder sheet", async () => {
    const concert = withSale({ on_sale_at: "2030-01-15T10:00" });
    const button = renderSaleAction(concert, stateOf(concert, NOW), { now: NOW, anchor: "x" });
    document.body.replaceChildren(button);
    button.click();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(document.querySelector("dialog.remind-sheet, dialog [class*=remind]")).not.toBeNull();
  });
});
