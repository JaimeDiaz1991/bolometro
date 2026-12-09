// BOLO-144: datos de venta (`sale`) y `announcedOn` en el modelo, la API y el JSON-LD.
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { handle } from "../worker/index.js";
import { createRepository } from "../worker/repository.js";
import { buildMusicEvent } from "../worker/jsonld.js";
import {
  CHANNEL_KINDS, HISTORY_CHANGES, PRESALE_KINDS, normalizeHistory, normalizeSale, sanitizeConcert,
} from "../worker/concerts.js";

const concert = { date: "2027-03-20", time: "21:00", city: "Madrid", venue: "Sala Uno", ticket_url: "https://t.example/e", source: "https://s.example", checked_on: "2026-12-01" };
const presale = {
  name: "Preventa fan club", kind: "fan_club", registration_url: "https://t.example/registro", registration_ends_at: "2026-12-09T12:00",
  starts_at: "2026-12-10T10:00", ends_at: "2026-12-11T10:00", code_required: true, limit_per_person: 4, url: "https://t.example/preventa",
};
const sale = {
  on_sale_at: "2026-12-12T10:00", limit_per_person: 6, price_may_vary: false, presales: [presale],
  channels: [{ kind: "ticketer", name: "Ticketera", url: "https://t.example/e", note: "Gastos aparte" }, { kind: "box_office", name: "Taquilla", url: null }],
  resale: { name: "Reventa oficial", url: "https://t.example/reventa" },
  source: "https://s.example/venta", checked_on: "2026-12-02",
};
const norm = (over = {}, c = concert) => normalizeSale({ ...sale, ...over }, c);

const pyList = (name) => {
  const py = readFileSync("src/concerts.py", "utf8");
  return py.match(new RegExp(`^${name} = \\(([^)]*)\\)`, "m"))[1].match(/"([a-z_]+)"/g).map((s) => s.slice(1, -1));
};

describe("paridad con src/concerts.py", () => {
  it("listas cerradas", () => {
    expect(PRESALE_KINDS).toEqual(pyList("PRESALE_KINDS"));
    expect(CHANNEL_KINDS).toEqual(pyList("CHANNEL_KINDS"));
    expect(HISTORY_CHANGES).toEqual(pyList("HISTORY_CHANGES"));
  });
});

describe("normalizeSale", () => {
  it("convierte a camelCase", () => {
    expect(norm()).toEqual({
      onSaleAt: "2026-12-12T10:00", limitPerPerson: 6, priceMayVary: false,
      presales: [{
        name: "Preventa fan club", kind: "fan_club", registrationUrl: "https://t.example/registro", registrationEndsAt: "2026-12-09T12:00",
        startsAt: "2026-12-10T10:00", endsAt: "2026-12-11T10:00", codeRequired: true, limitPerPerson: 4, url: "https://t.example/preventa",
      }],
      channels: [{ kind: "ticketer", name: "Ticketera", url: "https://t.example/e", note: "Gastos aparte" }, { kind: "box_office", name: "Taquilla", url: null, note: null }],
      resale: { name: "Reventa oficial", url: "https://t.example/reventa" },
      source: "https://s.example/venta", checkedOn: "2026-12-02",
    });
  });

  it("minimo: nulos y listas vacias", () => {
    expect(normalizeSale({ source: "https://x.example", checked_on: "2026-12-02" }, concert)).toEqual({
      onSaleAt: null, limitPerPerson: null, priceMayVary: null, presales: [], channels: [], resale: null, source: "https://x.example", checkedOn: "2026-12-02",
    });
  });

  it("sin sale, estados cancelado/aplazado => null", () => {
    expect(normalizeSale(undefined, concert)).toBeNull();
    expect(normalizeSale(null, concert)).toBeNull();
    expect(normalizeSale(sale, { ...concert, status: "cancelled" })).toBeNull();
    expect(normalizeSale(sale, { ...concert, status: "postponed" })).toBeNull();
    expect(normalizeSale(sale, { ...concert, status: "sold_out" })).not.toBeNull();
  });

  it.each([
    ["on_sale_at sin hora", { on_sale_at: "2026-12-12" }],
    ["on_sale_at fecha imposible", { on_sale_at: "2026-13-12T10:00" }],
    ["venta general no antes del concierto", { on_sale_at: "2027-03-20T22:00" }],
    ["limite 0", { limit_per_person: 0 }],
    ["limite 21", { limit_per_person: 21 }],
    ["limite decimal", { limit_per_person: 1.5 }],
    ["price_may_vary no bool", { price_may_vary: "si" }],
    ["sin source", { source: undefined }],
    ["source http", { source: "http://x.example" }],
    ["sin checked_on", { checked_on: undefined }],
    ["7 preventas", { presales: Array(7).fill(presale) }],
    ["7 canales", { channels: Array(7).fill({ kind: "other", name: "x", url: null }) }],
    ["preventa kind", { presales: [{ ...presale, kind: "otro" }] }],
    ["preventa nombre con HTML", { presales: [{ ...presale, name: "<b>" }] }],
    ["preventa url http", { presales: [{ ...presale, url: "http://t.example" }] }],
    ["preventa url con utm", { presales: [{ ...presale, url: "https://t.example/p?utm_source=a" }] }],
    ["preventa ends_at no posterior", { presales: [{ ...presale, ends_at: presale.starts_at }] }],
    ["preventa despues del concierto", { presales: [{ ...presale, starts_at: "2027-03-21T10:00", ends_at: null }] }],
    ["inscripcion sin fin", { presales: [{ ...presale, registration_ends_at: undefined }] }],
    ["inscripcion sin url", { presales: [{ ...presale, registration_url: undefined }] }],
    ["inscripcion no termina antes", { presales: [{ ...presale, registration_ends_at: presale.starts_at }] }],
    ["canal kind", { channels: [{ kind: "x", name: "n", url: null }] }],
    ["canal sin url", { channels: [{ kind: "other", name: "n" }] }],
    ["canal url http", { channels: [{ kind: "other", name: "n", url: "http://x.example" }] }],
    ["canal nota con HTML", { channels: [{ kind: "other", name: "n", url: null, note: "<b>" }] }],
    ["canal nota larga", { channels: [{ kind: "other", name: "n", url: null, note: "a".repeat(101) }] }],
    ["reventa sin url", { resale: { name: "x" } }],
    ["reventa con utm", { resale: { name: "x", url: "https://t.example/r?utm_campaign=a" } }],
  ])("invalido => null: %s", (_n, over) => {
    expect(norm(over)).toBeNull();
  });
});

describe("sanitizeConcert", () => {
  it("sale y announcedOn: null sin datos y con valor", () => {
    const empty = sanitizeConcert(concert);
    expect(empty.sale).toBeNull();
    expect(empty.announcedOn).toBeNull();
    const full = sanitizeConcert({ ...concert, sale, announced_on: "2026-11-30" });
    expect(full.sale.onSaleAt).toBe("2026-12-12T10:00");
    expect(full.announcedOn).toBe("2026-11-30");
    expect(sanitizeConcert({ ...concert, announced_on: "ayer" }).announcedOn).toBeNull();
    expect(sanitizeConcert({ ...concert, status: "cancelled", sale }).sale).toBeNull();
  });
});

describe("history con on_sale, presale y channel", () => {
  it("acepta los nuevos cambios", () => {
    const e = (change) => ({ on: "2026-12-01", change, from: null, to: "x" });
    expect(normalizeHistory(["on_sale", "presale", "channel"].map(e))).toHaveLength(3);
  });
});

describe("API", () => {
  const NOW = new Date("2026-12-02T10:00:00Z");
  const repository = createRepository({
    styles: [],
    bands: [{ slug: "a", name: "A", styles: {}, updated_on: "2026-12-01", sources: [], concerts: [
      { ...concert, sale, announced_on: "2026-11-30" },
      { ...concert, date: "2027-04-01", city: "Bilbao" },
    ] }],
  });
  const get = (path) => handle(new Request(`https://b.example${path}`), { ASSETS: { fetch: vi.fn() } }, { now: NOW, repository });

  it("/api/concerts y /api/concerts/:slug exponen sale y announcedOn", async () => {
    const list = (await (await get("/api/concerts")).json()).concerts;
    const withSale = list.find((c) => c.city === "Madrid");
    const without = list.find((c) => c.city === "Bilbao");
    expect(withSale.sale.onSaleAt).toBe("2026-12-12T10:00");
    expect(withSale.sale.presales[0].registrationEndsAt).toBe("2026-12-09T12:00");
    expect(withSale.announcedOn).toBe("2026-11-30");
    expect(without.sale).toBeNull();
    expect(without.announcedOn).toBeNull();
    const one = await (await get(`/api/concerts/${withSale.slug}`)).json();
    expect(one.sale.checkedOn).toBe("2026-12-02");
    expect(one.announcedOn).toBe("2026-11-30");
    const none = await (await get(`/api/concerts/${without.slug}`)).json();
    expect(none.sale).toBeNull();
  });
});

describe("JSON-LD", () => {
  const base = { ...sanitizeConcert({ ...concert, ticket_url: null, ticket_note: "not_on_sale_yet", sale }), slug: "s", band: { slug: "a", name: "A" } };
  const build = (c, today) => buildMusicEvent(c, { origin: "https://b.example", today });

  it("una Offer por canal con url; venta futura => PreOrder y validFrom con zona de Madrid", () => {
    const e = build(base, "2026-12-02");
    expect(e.offers).toEqual([
      expect.objectContaining({ "@type": "Offer", name: "Ticketera", url: "https://t.example/e", availability: "https://schema.org/PreOrder", validFrom: "2026-12-12T10:00:00+01:00" }),
    ]);
  });

  it("verano: +02:00", () => {
    const c = { ...base, sale: { ...base.sale, onSaleAt: "2027-06-01T10:00" }, date: "2027-07-01" };
    expect(build(c, "2027-01-01").offers[0].validFrom).toBe("2027-06-01T10:00:00+02:00");
  });

  it("venta ya abierta: InStock y sin validFrom", () => {
    const e = build(base, "2026-12-20");
    expect(e.offers[0].availability).toBe("https://schema.org/InStock");
    expect(e.offers[0]).not.toHaveProperty("validFrom");
  });

  it("varios canales con url dan varias ofertas; el ticket_url no se duplica", () => {
    const channels = [
      { kind: "ticketer", name: "T1", url: "https://t.example/e", note: null },
      { kind: "venue_web", name: "Sala", url: "https://sala.example/e", note: null },
    ];
    const c = { ...base, ticket_url: "https://t.example/e", sale: { ...base.sale, channels } };
    const e = build(c, "2026-12-20");
    expect(e.offers.map((o) => o.url)).toEqual(["https://t.example/e", "https://sala.example/e"]);
  });

  it("sin sale: igual que antes (un solo objeto Offer)", () => {
    const c = { ...base, sale: null, ticket_url: "https://t.example/e" };
    expect(build(c, "2026-12-02").offers["@type"]).toBe("Offer");
  });
});
