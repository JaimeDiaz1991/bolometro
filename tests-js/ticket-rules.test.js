// @vitest-environment happy-dom
// BOLO-85: price freshness and ticket_check rules (worker + front).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { concertsResponse, normalizeTicketCheck, TICKET_CHECK_AVAILABILITIES, TICKET_CHECK_STATES } from "../worker/concerts.js";
import { LIMITED_STALE_AFTER_DAYS, PRICE_STALE_AFTER_DAYS, isPriceFresh } from "../web/src/staleness.js";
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
  const check = (state, availability = null) => ({ state, checked_on: TODAY, source: "https://tickets.example/x", availability });

  it("is always present: null when missing", () => expect(body({ ticket_url: "https://t.example/x" }).ticket_check).toBeNull());
  it("is exposed when valid and the link is kept for ok", () => {
    const c = body({ ticket_url: "https://t.example/x", ticket_check: check("ok") });
    expect(c.ticket_check).toEqual(check("ok"));
    expect(c.ticket_url).toBe("https://t.example/x");
  });
  it("exposes a valid availability, null if absent and drops the check if invalid", () => {
    const raw = { state: "ok", checked_on: TODAY, source: "https://tickets.example/x" };
    for (const a of ["on_sale", "limited", "not_on_sale_yet", "sold_out"]) {
      expect(body({ ticket_url: "https://t.example/x", ticket_check: { ...raw, availability: a } }).ticket_check.availability).toBe(a);
    }
    expect(body({ ticket_url: "https://t.example/x", ticket_check: raw }).ticket_check.availability).toBeNull();
    expect(body({ ticket_url: "https://t.example/x", ticket_check: { ...raw, availability: "nope" } }).ticket_check).toBeNull();
  });
  it("keeps the availability lists of Python and JS identical", () => {
    const py = readFileSync(join(process.cwd(), "src/concerts.py"), "utf8");
    const list = py.match(/TICKET_CHECK_AVAILABILITIES = \(([^)]*)\)/)[1].match(/"[a-z_]+"/g).map((x) => x.slice(1, -1));
    expect(list).toEqual(TICKET_CHECK_AVAILABILITIES);
  });
  it("keeps LIMITED_STALE_AFTER_DAYS equal in Python and JS", () => {
    const py = readFileSync(join(process.cwd(), "src/ticketing.py"), "utf8");
    expect(Number(py.match(/^LIMITED_STALE_AFTER_DAYS = (\d+)/m)[1])).toBe(LIMITED_STALE_AFTER_DAYS);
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
