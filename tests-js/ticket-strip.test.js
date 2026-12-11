import { describe, expect, it } from "vitest";
import { buildStrip, canShowStrip, classify, GROUP_LIMIT, STRIP_HREF } from "../web/src/ticket-strip.js";
import { madridToUtcMs } from "../web/src/shared/dates.ts";

const NOW = new Date(madridToUtcMs("2026-12-08", "12:00"));
const base = { slug: "a", bandSlug: "a", date: "2027-06-01", city: "Madrid", ticket_url: "https://t.example/e" };
const registration = (endsAt, extra = {}) => ({
  ...base,
  ...extra,
  sale: { presales: [{ starts_at: "2027-01-10T10:00", registration_url: "https://r.example/", registration_ends_at: endsAt }] },
});
const opens = (at, extra = {}) => ({ ...base, ...extra, sale: { on_sale_at: at } });
const group = (c) => classify(c, NOW, [])?.group ?? null;

describe("classify: 72 horas y 14 dias exactos", () => {
  it("inscripcion que cierra a 72 h exactas es urgente; un minuto mas no", () => {
    expect(group(registration("2026-12-11T12:00"))).toBe("urgent");
    expect(group(registration("2026-12-11T12:01"))).toBe(null);
  });
  it("apertura a 72 h exactas es urgente; un minuto mas pasa a proximas", () => {
    expect(group(opens("2026-12-11T12:00"))).toBe("urgent");
    expect(group(opens("2026-12-11T12:01"))).toBe("soon");
  });
  it("14 dias exactos entra en proximas; un minuto mas no", () => {
    expect(group(opens("2026-12-22T12:00"))).toBe("soon");
    expect(group(opens("2026-12-22T12:01"))).toBe(null);
  });
  it("preventa abierta sin fin es urgente", () => {
    const c = { ...base, sale: { presales: [{ starts_at: "2026-12-08T10:00", url: "https://p.example/" }] } };
    expect(classify(c, NOW, []).group).toBe("urgent");
    expect(classify(c, NOW, []).deadline).toBe(Infinity);
  });
});

describe("classify: ultimas y nuevos", () => {
  const limited = (checked_on) => ({ ...base, ticket_check: { state: "ok", availability: "limited", checked_on } });
  it("limited vigente y back_on_sale van a ultimas; limited caducado no", () => {
    expect(group(limited("2026-12-08"))).toBe("last");
    expect(group(limited("2026-12-04"))).toBe(null);
    const back = { ...base, history: [{ on: "2026-12-07", change: "status", from: "sold_out", to: "on_sale" }] };
    expect(group(back)).toBe("last");
  });
  it("anunciado reciente va a nuevos y la fecha extra lleva marca", () => {
    const fresh = { ...base, announced_on: "2026-12-06" };
    expect(group(fresh)).toBe("new");
    const sold = { ...base, slug: "b", status: "sold_out" };
    expect(classify(fresh, NOW, [sold]).state.isExtraDate).toBe(true);
    expect(classify(fresh, NOW, []).state.isExtraDate).toBe(false);
  });
  it("va a un solo grupo, por prioridad", () => {
    expect(group(opens("2026-12-09T10:00", { announced_on: "2026-12-07" }))).toBe("urgent");
  });
  it("excluye cancelados, agotados y pasados", () => {
    const fresh = { ...base, announced_on: "2026-12-06" };
    expect(group({ ...fresh, status: "cancelled" })).toBe(null);
    expect(group({ ...fresh, status: "sold_out" })).toBe(null);
    expect(group({ ...fresh, date: "2026-12-01" })).toBe(null);
  });
});

describe("buildStrip", () => {
  const mk = (slug, at, extra = {}) => opens(at, { slug, bandSlug: slug, ...extra });
  it("ordena por hora limite y pone favoritos primero", () => {
    const list = [mk("x", "2026-12-10T10:00"), mk("y", "2026-12-09T10:00"), mk("z", "2026-12-11T10:00")];
    const [g] = buildStrip(list, { now: NOW, favorites: new Set(["z"]) });
    expect(g.id).toBe("urgent");
    expect(g.items.map((i) => i.concert.slug)).toEqual(["z", "y", "x"]);
  });
  it("recorta a 8 por grupo", () => {
    const list = Array.from({ length: 12 }, (_, i) => mk(`s${i}`, "2026-12-09T10:00"));
    expect(buildStrip(list, { now: NOW })[0].items).toHaveLength(GROUP_LIMIT);
  });
  it("omite grupos vacios y devuelve [] sin nada", () => {
    expect(buildStrip([base], { now: NOW })).toEqual([]);
    const ids = buildStrip([mk("a", "2026-12-09T10:00"), mk("b", "2026-12-20T10:00")], { now: NOW }).map((g) => g.id);
    expect(ids).toEqual(["urgent", "soon"]);
  });
});

describe("canShowStrip", () => {
  it("solo sin filtros, busqueda ni ciudad del mapa", () => {
    expect(canShowStrip({ filters: {} })).toBe(true);
    expect(canShowStrip({ filters: { city: "Madrid" } })).toBe(false);
    expect(canShowStrip({ filters: { q: "x" } })).toBe(false);
    expect(canShowStrip({ filters: {}, mapCity: "Madrid" })).toBe(false);
  });
  it("STRIP_HREF es /entradas", () => expect(STRIP_HREF).toBe("/entradas"));
});

describe("salesThisWeek (BOLO-152)", () => {
  it("0 sin ventas, cuenta aperturas a <=7 dias y preventas abiertas, no a 8 dias", async () => {
    const { salesThisWeek } = await import("../web/src/ticket-strip.js");
    expect(salesThisWeek([], NOW)).toBe(0);
    expect(salesThisWeek([{ ...base }], NOW)).toBe(0);
    expect(salesThisWeek([opens("2026-12-15T12:00"), opens("2026-12-10T10:00"), opens("2026-12-09T10:00")], NOW)).toBe(3);
    expect(salesThisWeek([opens("2026-12-15T12:01")], NOW)).toBe(0); // 8 dias
    const presale = { ...base, sale: { presales: [{ starts_at: "2026-12-08T10:00", url: "https://p.example/" }] } };
    expect(salesThisWeek([presale], NOW)).toBe(1);
  });
});
