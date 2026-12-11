import { describe, expect, it } from "vitest";
import { buildSalesAgenda, groupByMilestoneDay, SECTION_IDS } from "../web/src/sales-agenda.js";
import { madridToUtcMs } from "../web/src/shared/dates.ts";

const NOW = new Date(madridToUtcMs("2026-12-08", "12:00"));
const base = { slug: "a", bandSlug: "a", date: "2027-06-01", city: "Madrid", ticket_url: "https://t.example/e" };
const opens = (slug, at, extra = {}) => ({ ...base, slug, bandSlug: slug, ...extra, sale: { on_sale_at: at } });
const ids = (sections) => sections.map((s) => s.id);

describe("buildSalesAgenda", () => {
  it("sin conciertos de venta devuelve []", () => {
    expect(buildSalesAgenda([], { now: NOW })).toEqual([]);
    expect(buildSalesAgenda([{ ...base }], { now: NOW })).toEqual([]);
  });
  it("solo secciones no vacias, en orden fijo", () => {
    const sections = buildSalesAgenda([opens("x", "2026-12-15T10:00"), { ...base, slug: "y", bandSlug: "y", status: "sold_out" }], { now: NOW });
    expect(ids(sections)).toEqual(["soon"]);
    expect(SECTION_IDS).toEqual(["registration", "presale", "soon", "limited", "back", "new"]);
  });
  it("ordena por el cierre mas cercano", () => {
    const [soon] = buildSalesAgenda([opens("b", "2026-12-20T10:00"), opens("a", "2026-12-10T10:00")], { now: NOW });
    expect(soon.items.map((i) => i.concert.slug)).toEqual(["a", "b"]);
  });
  it("favoritos primero", () => {
    const [soon] = buildSalesAgenda([opens("a", "2026-12-10T10:00"), opens("b", "2026-12-20T10:00")], { now: NOW, favorites: new Set(["b"]) });
    expect(soon.items.map((i) => i.concert.slug)).toEqual(["b", "a"]);
  });
  it("no tiene limite de 8 por seccion", () => {
    const many = Array.from({ length: 12 }, (_, i) => opens(`g${i}`, "2026-12-15T10:00"));
    expect(buildSalesAgenda(many, { now: NOW })[0].items).toHaveLength(12);
  });
  it("fuera de 14 dias no entra en proximas", () => {
    expect(buildSalesAgenda([opens("a", "2026-12-30T10:00")], { now: NOW })).toEqual([]);
  });
});

describe("groupByMilestoneDay", () => {
  it("agrupa por dia de Madrid con la hora de cada fila", () => {
    const [soon] = buildSalesAgenda([opens("a", "2026-12-10T10:00"), opens("b", "2026-12-10T18:30"), opens("c", "2026-12-12T09:00")], { now: NOW });
    const days = groupByMilestoneDay(soon.items);
    expect(days.map((d) => d.day)).toEqual(["2026-12-10", "2026-12-12"]);
    expect(days[0].items.map((i) => i.time)).toEqual(["10:00", "18:30"]);
  });
});
