// @vitest-environment happy-dom
// BOLO-153: useful empty state
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { initI18n, setLanguage } from "../web/src/i18n.js";
import { culprits, nearestSales, removeFilter } from "../web/src/empty-state.js";
import { renderList } from "../web/src/render.js";
import { madridToUtcMs } from "../web/src/shared/dates.ts";

const NOW = new Date(madridToUtcMs("2026-12-10", "12:00"));
const mk = (slug, extra = {}) => ({ slug, artist: slug, bandSlug: slug, city: "Madrid", venue: "Sala", date: "2027-06-01", fullDate: "1 jun 2027", ticketUrl: "https://t.example/x", status: null, ...extra });
const soonAt = (at) => mk(`s-${at}`, { ticketUrl: null, sale: { on_sale_at: at } });
const CONCERTS = [mk("a"), mk("b", { city: "Burgos" }), soonAt("2026-12-20T10:00"), soonAt("2026-12-11T10:00"), soonAt("2026-12-15T10:00"), soonAt("2026-12-30T10:00"), soonAt("2026-12-09T10:00")];

beforeAll(async () => { await initI18n("es"); });
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  await setLanguage("es", { storage: null });
});
afterEach(() => vi.useRealTimers());

describe("pure helpers", () => {
  it("removeFilter drops only its key", () => {
    const f = { city: "Madrid", style: "metal", from: "2026-12-11", to: "2026-12-13", q: "x", onlyFavorites: true, venta: "soon", near: { city: "Madrid", radius: 25 }, hideFestivals: true };
    for (const [key, gone] of [["city", ["city"]], ["style", ["style"]], ["dates", ["from", "to"]], ["q", ["q"]], ["onlyFavorites", ["onlyFavorites"]], ["venta", ["venta"]], ["near", ["near"]], ["hideFestivals", ["hideFestivals"]]]) {
      const next = removeFilter(f, key);
      for (const k of gone) expect(next[k]).toBeFalsy();
      for (const k of Object.keys(f).filter((k) => !gone.includes(k))) expect(next[k]).toEqual(f[k]);
    }
  });
  it("culprits are the filters whose removal unblocks results", () => {
    expect(culprits(CONCERTS, { city: "Burgos", venta: "soon", style: "" }, [], NOW)).toEqual(["city", "venta"]);
    expect(culprits([mk("a")], { city: "Burgos", q: "zzz" }, [], NOW)).toEqual([]);
  });
  it("nearestSales: at most 3, nearest first, ignores past ones", () => {
    const found = nearestSales(CONCERTS, NOW, 3);
    expect(found.map((f) => f.opensAt)).toEqual(["2026-12-11T10:00", "2026-12-15T10:00", "2026-12-20T10:00"]);
    expect(nearestSales([mk("a")], NOW)).toEqual([]);
  });
});

describe("renderList empty state", () => {
  const paint = (filters, concerts = CONCERTS) => {
    document.body.innerHTML = '<main><div id="c"></div></main>';
    const container = document.getElementById("c");
    const state = { filters };
    const onFilters = vi.fn();
    renderList(container, { concerts, updated: null, sources: [] }, state, { onFilters, linkBands: true });
    return { container, state, onFilters };
  };
  it("lists removal buttons, widen dates and sales soon", () => {
    const { container, onFilters } = paint({ city: "Burgos", style: "", q: "zzz" });
    const buttons = [...container.querySelectorAll(".empty [data-remove]")];
    expect(buttons.map((b) => b.dataset.remove)).toEqual(["city", "q"]);
    expect(container.querySelector(".empty-widen")).toBeNull();
    expect(container.querySelectorAll(".empty-soon a").length).toBe(3);
    buttons[1].click();
    expect(onFilters).toHaveBeenCalledWith(expect.objectContaining({ city: "Burgos" }));
    expect(onFilters.mock.calls.at(-1)[0].q).toBeUndefined();
  });
  it("widen dates only with from and removes from/to", () => {
    const { container, onFilters } = paint({ city: "", style: "", from: "2026-12-11", to: "2026-12-13" });
    container.querySelector(".empty-widen").click();
    const last = onFilters.mock.calls.at(-1)[0];
    expect(last.from).toBeUndefined();
    expect(last.to).toBeUndefined();
  });
  it("no empty help with results", () => {
    const { container } = paint({ city: "Madrid", style: "" });
    expect(container.querySelector("#no-concerts").hidden).toBe(true);
  });
});
