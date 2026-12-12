// @vitest-environment happy-dom
// BOLO-153: quick chips (pure part and render) with a fixed clock
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { initI18n, setLanguage } from "../web/src/i18n.js";
import { activeFilterCount, chipCounts, chipToFilters, filtersToChips, renderQuickChips, weekendRange } from "../web/src/quick-chips.js";
import { readFilters, sanitizeFilters, writeFilters } from "../web/src/filters.js";
import { madridToUtcMs } from "../web/src/shared/dates.ts";

const NOW = new Date(madridToUtcMs("2026-12-10", "12:00")); // Thursday
const SELLER = "https://tickets.example/x";
const mk = (slug, extra = {}) => ({ slug, artist: slug, bandSlug: slug, city: "Madrid", venue: "Sala", date: "2027-06-01", ticketUrl: SELLER, status: null, ...extra });
const CONCERTS = [
  mk("a"), // on sale
  mk("b", { ticketUrl: null, sale: { on_sale_at: "2026-12-20T10:00" } }), // soon
  mk("c", { ticketCheck: { state: "ok", availability: "limited", checked_on: "2026-12-09" } }), // limited
  mk("d", { date: "2026-12-12" }), // saturday
];

beforeAll(async () => { await initI18n("es"); });
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  await setLanguage("es", { storage: null });
});
afterEach(() => vi.useRealTimers());

describe("weekendRange", () => {
  it.each([
    ["2026-12-07", "2026-12-11", "2026-12-13"], // Monday
    ["2026-12-11", "2026-12-11", "2026-12-13"], // Friday
    ["2026-12-12", "2026-12-12", "2026-12-13"], // Saturday
    ["2026-12-13", "2026-12-13", "2026-12-13"], // Sunday
    ["2026-12-30", "2027-01-01", "2027-01-03"], // across months
  ])("%s", (today, from, to) => expect(weekendRange(today)).toEqual({ from, to }));
});

describe("chip <-> URL", () => {
  it("round trip and combination", () => {
    const today = "2026-12-10";
    let f = chipToFilters("weekend", { city: "", style: "" }, today);
    f = chipToFilters("favorites", f, today);
    expect(filtersToChips(f, today)).toEqual(["weekend", "favorites"]);
    expect(readFilters(writeFilters(f)).onlyFavorites).toBe(true);
    expect(filtersToChips(chipToFilters("weekend", f, today), today)).toEqual(["favorites"]);
  });
  it("sale chips exclude each other", () => {
    const today = "2026-12-10";
    const f = chipToFilters("soon", chipToFilters("on_sale", { city: "" }, today), today);
    expect(f.venta).toBe("soon");
    expect(filtersToChips(f, today)).toEqual(["soon"]);
  });
  it("?venta= survives the URL and an invalid value is dropped", () => {
    expect(readFilters("?venta=soon").venta).toBe("soon");
    expect(readFilters("?venta=hack").venta).toBeUndefined();
    expect(writeFilters({ venta: "limited" })).toBe("?venta=limited");
    expect(sanitizeFilters({ venta: "nope" }, { cities: [] }).venta).toBeUndefined();
  });
  it("activeFilterCount includes the sale chip and favorites once", () => {
    expect(activeFilterCount({ city: "Madrid", venta: "soon", onlyFavorites: true, from: "2026-12-11", to: "2026-12-13" })).toBe(3);
  });
});

describe("counts and render", () => {
  it("counts each chip on top of the other filters", () => {
    const c = chipCounts(CONCERTS, { city: "" }, { today: "2026-12-10", now: NOW });
    expect(c).toMatchObject({ weekend: 1, on_sale: 3, soon: 1, limited: 1, favorites: 0 });
  });
  it("disables chips at 0 unless active, with aria-pressed and update", () => {
    const update = vi.fn();
    const node = renderQuickChips({ filters: { city: "", venta: "soon" }, concerts: CONCERTS, update, now: NOW });
    expect(node.getAttribute("role")).toBe("group");
    const chip = (id) => node.querySelector(`#chip-${id}`);
    expect(chip("favorites").disabled).toBe(true);
    expect(chip("favorites").textContent).toContain("(0)");
    expect(chip("soon").getAttribute("aria-pressed")).toBe("true");
    chip("limited").click();
    expect(update).toHaveBeenCalledWith({ city: "", venta: "limited" }, "chip-limited");
    chip("soon").click();
    expect(update).toHaveBeenLastCalledWith({ city: "" }, "chip-soon");
    const zero = renderQuickChips({ filters: { city: "", onlyFavorites: true }, concerts: [], update, now: NOW });
    expect(zero.querySelector("#chip-favorites").disabled).toBe(false);
  });
});
