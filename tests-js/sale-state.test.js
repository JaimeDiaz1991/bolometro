import { describe, expect, it } from "vitest";
import en from "../web/src/locales/en.json";
import es from "../web/src/locales/es.json";
import { ACTION_KEYS, primaryAction, saleState, saleTexts } from "../web/src/shared/sale-state.ts";
import { madridToUtcMs } from "../web/src/shared/dates.ts";

const at = (local) => new Date(madridToUtcMs(...local.split("T")));
const NOW = at("2026-12-08T12:00");
const URL_ = "https://tickets.example/e";
const base = { slug: "a", date: "2027-06-01", city: "Madrid", ticket_url: URL_ };
const presale = {
  starts_at: "2026-12-10T10:00",
  ends_at: "2026-12-11T23:59",
  registration_url: "https://r.example/",
  registration_ends_at: "2026-12-09T22:00",
  url: "https://p.example/",
  code_required: true,
  limit_per_person: 2,
};
const withPresale = { ...base, sale: { on_sale_at: "2026-12-12T10:00", limit_per_person: 4, presales: [presale] } };
const limited = (checked_on) => ({ ...base, ticket_check: { state: "ok", availability: "limited", checked_on } });
const back = (on) => ({ ...base, history: [{ on, change: "status", from: "sold_out", to: "on_sale" }] });

describe("saleState kinds", () => {
  it.each([
    ["cancelled", { ...withPresale, status: "cancelled" }, "none"],
    ["postponed", { ...base, status: "postponed" }, "none"],
    ["back_on_sale", back("2026-12-05"), "buy"],
    ["on_sale", back("2026-12-04"), "buy"], // 4 days ago: no longer
    ["sold_out", { ...base, status: "sold_out" }, "none"],
    ["sold_out", { ...base, status: "sold_out", sale: { resale: { url: URL_ } } }, "resale"],
    ["registration_open", withPresale, "register"],
    ["on_sale_soon", { ...base, sale: { on_sale_at: "2026-12-12T10:00" } }, "remind"],
    ["limited", limited("2026-12-05"), "buy"],
    ["on_sale", limited("2026-12-04"), "buy"], // stale
    ["on_sale", base, "buy"],
    ["free", { ...base, status: "free" }, "buy"],
    ["door_only", { date: "2027-06-01", ticket_note: "door_only" }, "none"],
    ["unknown", { date: "2027-06-01" }, "none"],
    ["back_on_sale", { ...base, history: [{ on: "2026-12-07", change: "status", from: "sold_out", to: null }] }, "buy"],
    ["unknown", { ...base, ticket_check: { state: "broken" }, sale: { channels: [{ url: URL_ }] } }, "none"],
    ["unknown", { date: "2027-06-01", ticketCheck: { state: "mismatch", source: URL_ }, sale: { channels: [{ url: URL_ }] } }, "none"],
    ["unknown", { date: "2027-06-01", ticket_note: "not_on_sale_yet" }, "none"],
    ["unknown", { ...base, date: "2026-12-01" }, "none"],
  ])("%s", (kind, concert, action) => {
    const state = saleState(concert, NOW);
    expect(state.kind).toBe(kind);
    expect(primaryAction(state)).toBe(action);
  });

  it.each([
    ["2026-12-09T21:59", "registration_open"],
    ["2026-12-09T22:00", "on_sale_soon"],
    ["2026-12-10T09:59", "on_sale_soon"],
    ["2026-12-10T10:00", "presale_open"],
    ["2026-12-11T23:58", "presale_open"],
    ["2026-12-11T23:59", "on_sale_soon"],
    ["2026-12-12T09:59", "on_sale_soon"],
    ["2026-12-12T10:00", "on_sale"],
  ])("boundary %s -> %s", (when, kind) => {
    expect(saleState(withPresale, at(when)).kind).toBe(kind);
  });

  // 10:00 Madrid is 08:00 UTC in summer time and 09:00 UTC in winter time
  it.each([
    ["2027-03-28T10:00", "2027-03-28T07:59:00Z", "2027-03-28T08:00:00Z"],
    ["2026-10-25T10:00", "2026-10-25T08:59:00Z", "2026-10-25T09:00:00Z"],
  ])("DST change %s", (on_sale_at, before, after) => {
    const concert = { ...base, sale: { on_sale_at } };
    expect(saleState(concert, new Date(before)).kind).toBe("on_sale_soon");
    expect(saleState(concert, new Date(after)).kind).toBe("on_sale");
  });

  it("builds the timeline in order with limits and URLs", () => {
    const { nextSteps } = saleState(withPresale, NOW);
    expect(nextSteps.map((s) => [s.type, s.limitPerPerson, s.url])).toEqual([
      ["registration", 2, "https://r.example/"],
      ["presale", 2, "https://p.example/"],
      ["general_sale", 4, URL_],
      ["concert", null, null],
    ]);
  });

  it("flags new and extra dates", () => {
    const concert = { ...base, announced_on: "2026-12-01" };
    const sibling = { slug: "b", date: "2027-06-02", city: "Madrid", status: "sold_out" };
    expect(saleState(concert, NOW, [concert, sibling])).toMatchObject({ isNew: true, isExtraDate: true });
    expect(saleState(concert, NOW, [{ ...sibling, city: "Bilbao" }]).isExtraDate).toBe(false);
    expect(saleState({ ...concert, announced_on: "2026-11-30" }, NOW, [sibling])).toMatchObject({
      isNew: false,
      isExtraDate: false,
    });
  });
});

describe("saleTexts", () => {
  const text = (concert, now = NOW) =>
    saleTexts(saleState(concert, now), now).map(({ key, params }) =>
      es[key].replace(/\{\{(\w+)\}\}/g, (_, p) => params[p]),
    );
  const soon = { ...base, sale: { on_sale_at: "2026-12-11T10:00" } };

  it("writes short dated lines", () => {
    expect(text(withPresale)).toEqual(["Inscr\u00edbete a la preventa antes del mi\u00e9 9, 22:00"]);
    expect(text(withPresale, at("2026-12-10T11:00"))).toEqual(["Preventa abierta hasta el vie 11, 23:59", "con c\u00f3digo"]);
    expect(text(soon)).toEqual(["A la venta el vie 11 dic, 10:00"]);
    expect(text(soon, at("2026-12-10T11:00"))).toEqual(["A la venta ma\u00f1ana a las 10:00"]);
    expect(text(soon, at("2026-12-11T08:00"))).toEqual(["A la venta hoy a las 10:00"]);
    expect(text(limited("2026-12-07"))).toEqual(["\u00daltimas entradas", "seg\u00fan tickets.example, comprobado el 7 dic"]);
  });

  it("has every key in es and en", () => {
    const source = Object.values(ACTION_KEYS).concat(
      ["BackOnSale", "OfficialResale", "PresaleOpen", "PresaleOpenUntil", "WithCode", "RegistrationOpen",
        "OpensOn", "OpensToday", "OpensTomorrow", "Limited", "LimitedDetail", "OnSale", "DoorOnly", "Unknown",
        "New", "ExtraDate", "Limit", "PriceMayVary"].map((k) => `sale${k}`),
      ["statusCancelled", "statusPostponed", "statusSoldOut", "statusFree"],
    );
    for (const key of source) {
      expect(es[key], key).toBeTruthy();
      expect(en[key], key).toBeTruthy();
    }
  });
});
