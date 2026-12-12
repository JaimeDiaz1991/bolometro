// @vitest-environment happy-dom
// BOLO-85: price freshness and ticket_check rules (worker + front).
import { describe, expect, it } from "vitest";
import { concertsResponse, normalizeTicketCheck, TICKET_CHECK_AVAILABILITIES, TICKET_CHECK_STATES } from "../worker/concerts.js";
import { PRICE_STALE_AFTER_DAYS, isPriceFresh } from "../web/src/staleness.js";
import { setLanguage } from "../web/src/i18n.js";
import { ticketAction, toViewModel } from "../web/src/view.js";

const TODAY = "2027-03-01";
const ago = (n) => new Date(Date.parse(`${TODAY}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

describe("isPriceFresh", () => {
  it("uses the 14 day threshold, the same as the Python mirror", () => {
    expect(PRICE_STALE_AFTER_DAYS).toBe(14);
    expect(isPriceFresh(TODAY, TODAY)).toBe(true);
    expect(isPriceFresh(ago(14), TODAY)).toBe(true);
    expect(isPriceFresh(ago(15), TODAY)).toBe(false);
  });
  it("is false without a valid date", () => {
    for (const bad of [null, undefined, "", "yesterday", 20270301]) expect(isPriceFresh(bad, TODAY)).toBe(false);
  });
});

describe("normalizeTicketCheck", () => {
  const OK = { state: "ok", checked_on: "2027-03-01", source: "https://tickets.example/x" };
  it("keeps a valid value with only the known keys", () => {
    expect(TICKET_CHECK_STATES).toEqual(["ok", "broken", "mismatch"]);
    expect(normalizeTicketCheck({ ...OK, extra: 1 })).toEqual({ ...OK, availability: null });
    expect(normalizeTicketCheck({ ...OK, state: "broken" }).state).toBe("broken");
  });
  it("exposes ticket_check.availability (BOLO-145); an invalid one becomes null without dropping the check", () => {
    expect(TICKET_CHECK_AVAILABILITIES).toEqual(["on_sale", "limited", "not_on_sale_yet", "sold_out"]);
    for (const a of TICKET_CHECK_AVAILABILITIES) expect(normalizeTicketCheck({ ...OK, availability: a }).availability).toBe(a);
    expect(normalizeTicketCheck({ ...OK, availability: "soon" })).toEqual({ ...OK, availability: null });
  });
  it("returns null for anything invalid or missing", () => {
    for (const bad of [undefined, null, "ok", [], { ...OK, state: "unknown" }, { ...OK, checked_on: "2027-13-40" },
      { ...OK, checked_on: "1/3/2027" }, { ...OK, source: "http://x.org" }, { state: "ok" }]) {
      expect(normalizeTicketCheck(bad)).toBeNull();
    }
  });
});

describe("ticket_check in the API", () => {
  const base = { date: "2027-03-10", city: "Madrid", venue: "S", source: "https://e.org", checked_on: TODAY };
  const body = (extra) => concertsResponse({ name: "A", updated_on: TODAY, concerts: [{ ...base, ...extra }] }, TODAY).concerts[0];
  const check = (state) => ({ state, checked_on: TODAY, source: "https://tickets.example/x" });

  it("is always present: null when missing", () => expect(body({ ticket_url: "https://t.example/x" }).ticket_check).toBeNull());
  it("is exposed when valid and the link is kept for ok", () => {
    const c = body({ ticket_url: "https://t.example/x", ticket_check: check("ok") });
    expect(c.ticket_check).toEqual({ ...check("ok"), availability: null });
    expect(c.ticket_url).toBe("https://t.example/x");
  });
  it("exposes ticket_check.availability in the API (BOLO-145)", () => {
    const c = body({ ticket_url: "https://t.example/x", ticket_check: { ...check("ok"), availability: "limited" } });
    expect(c.ticket_check.availability).toBe("limited");
  });
  it("hides ticket_url when the link is broken or does not match", () => {
    for (const state of ["broken", "mismatch"]) {
      const c = body({ ticket_url: "https://t.example/x", ticket_check: check(state) });
      expect(c.ticket_url).toBeNull();
      expect(c.ticket_check.state).toBe(state);
    }
  });
});

describe("front: price freshness", () => {
  const PRICE = { min: 18, max: 25, currency: "EUR", fees_included: false, door_min: null,
    source: "https://entradas.example/x", checked_on: ago(1) };
  const one = (extra) => toViewModel({ artist: "A", concerts: [
    { date: "2027-04-15", time: "21:00", city: "Bilbao", venue: "S", ticket_url: "https://entradas.example/x", ...extra },
  ] }, "en", TODAY).concerts[0];

  it("shows a fresh price", () => {
    setLanguage("en", { storage: null });
    expect(one({ price: PRICE }).price).not.toBeNull();
  });
  it("a stale price, or one without source or checked_on, is unknown (null)", () => {
    expect(one({ price: { ...PRICE, checked_on: ago(15) } }).price).toBeNull();
    expect(one({ price: { ...PRICE, source: undefined } }).price).toBeNull();
    expect(one({ price: { ...PRICE, source: "http://x.org" } }).price).toBeNull();
    expect(one({ price: { ...PRICE, checked_on: undefined } }).price).toBeNull();
  });
  it("broken or mismatching ticket_check hides the tickets link", () => {
    for (const state of ["broken", "mismatch"]) {
      const c = one({ ticket_check: { state, checked_on: TODAY, source: "https://entradas.example/x" } });
      expect(c.ticketUrl).toBeNull();
      expect(ticketAction(c)).toBeNull();
    }
    expect(ticketAction(one({ ticket_check: { state: "ok", checked_on: TODAY, source: "https://entradas.example/x" } }))).toEqual({ kind: "buy", url: "https://entradas.example/x" });
  });
  it("ticketAction ignores a broken check even on a view model that still has the url", () => {
    expect(ticketAction({ ticketUrl: "https://e.org/x", ticketCheck: "broken" })).toBeNull();
  });
  it("sold_out stays a secondary link", () => {
    expect(ticketAction(one({ status: "sold_out" }))).toEqual({ kind: "soldOut", url: "https://entradas.example/x" });
  });
});
