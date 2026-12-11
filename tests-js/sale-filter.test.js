import { describe, expect, it } from "vitest";
import { filterBySale, SALE_VALUES } from "../worker/sale-filter.js";
import { buildSalesAgenda } from "../web/src/sales-agenda.js";
import { madridToUtcMs } from "../web/src/shared/dates.ts";

const NOW = new Date(madridToUtcMs("2026-12-08", "12:00"));
const mk = (slug, extra) => ({ slug, band: { slug }, date: "2027-06-01", city: "Madrid", ticket_url: "https://t.example/e", ...extra });
const list = [
  mk("soon", { sale: { on_sale_at: "2026-12-10T10:00" } }),
  mk("far", { sale: { on_sale_at: "2027-02-10T10:00" } }),
  mk("reg", { sale: { presales: [{ starts_at: "2027-01-10T10:00", registration_url: "https://r.example/", registration_ends_at: "2026-12-09T10:00" }] } }),
  mk("pre", { sale: { presales: [{ starts_at: "2026-12-08T10:00", url: "https://p.example/" }] } }),
  mk("new", { announced_on: "2026-12-05" }),
  mk("old", {}),
];
const slugs = (v) => filterBySale(list, v, NOW).map((c) => c.slug);

describe("filterBySale", () => {
  it("valores admitidos", () => expect(SALE_VALUES).toEqual(["registration", "presale", "soon", "limited", "back", "new"]));
  it.each([["soon", ["soon"]], ["registration", ["reg"]], ["presale", ["pre"]], ["new", ["new"]]])("%s", (v, expected) => expect(slugs(v)).toEqual(expected));
  it("limited/back vacios sin datos", () => {
    expect(slugs("limited")).toEqual([]);
    expect(slugs("back")).toEqual([]);
  });
  it("espeja la clasificacion del cliente", () => {
    const client = buildSalesAgenda(list.map((c) => ({ ...c, bandSlug: c.band.slug })), { now: NOW });
    for (const s of client) expect(slugs(s.id).sort()).toEqual(s.items.map((i) => i.concert.slug).sort());
  });
});
