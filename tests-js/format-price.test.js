// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { formatPrice } from "../web/src/format.ts";
import { setLanguage } from "../web/src/i18n.js";

// Intl output uses non-breaking spaces; compare with normal ones
const flat = (s) => s.replace(/[  ]/g, " ");
const base = { currency: "EUR", fees_included: null, door_min: null, source: "https://t.example/x", checked_on: "2026-12-03" };

beforeEach(() => setLanguage("en", { storage: null }));

describe("formatPrice", () => {
  it("returns null without a price", () => {
    expect(formatPrice(null, "en")).toBeNull();
    expect(formatPrice(undefined, "en")).toBeNull();
  });

  it("single price (min equal to max) and integer amounts without decimals", () => {
    const r = formatPrice({ ...base, min: 18, max: 18 }, "en");
    expect(flat(r.text)).toBe("€18");
    expect(r.feesText).toBeNull();
    expect(r.doorText).toBeNull();
  });

  it("decimal amounts keep two decimals", () => {
    expect(flat(formatPrice({ ...base, min: 18.5, max: 18.5 }, "en").text)).toBe("€18.50");
  });

  it("only min reads as 'from'", () => {
    expect(flat(formatPrice({ ...base, min: 15, max: null }, "en").text)).toBe("From €15");
  });

  it("range", () => {
    expect(flat(formatPrice({ ...base, min: 18, max: 25.5 }, "en").text)).toBe("€18 – €25.50");
  });

  it("uses the locale for the currency format", () => {
    setLanguage("es", { storage: null });
    expect(flat(formatPrice({ ...base, min: 18, max: 25 }, "es").text)).toBe("18 € – 25 €");
    expect(flat(formatPrice({ ...base, min: 18.5, max: 18.5 }, "es").text)).toBe("18,50 €");
  });

  it("booking fees: included, extra, or nothing", () => {
    expect(formatPrice({ ...base, min: 10, fees_included: true }, "en").feesText).toBe("booking fees included");
    expect(formatPrice({ ...base, min: 10, fees_included: false }, "en").feesText).toBe("+ booking fees");
    expect(formatPrice({ ...base, min: 10, fees_included: null }, "en").feesText).toBeNull();
  });

  it("fees amount (BOLO-82)", () => {
    const p = { ...base, min: 30, max: 30, fees_included: false, fees: 3 };
    expect(flat(formatPrice(p, "en").feesText)).toBe("+ €3 booking fees");
    setLanguage("es", { storage: null });
    expect(flat(formatPrice(p, "es").feesText)).toBe("+ 3 € de gastos");
    // without amount, or with unknown fees_included, nothing changes
    expect(formatPrice({ ...p, fees: null }, "es").feesText).toBe("+ gastos de gesti\u00f3n");
    expect(formatPrice({ ...p, fees_included: null, fees: null }, "es").feesText).toBeNull();
  });

  it("box office price", () => {
    expect(flat(formatPrice({ ...base, min: 10, door_min: 12 }, "en").doorText)).toBe("€12 at the door");
  });

  it("zero is a valid amount", () => {
    expect(flat(formatPrice({ ...base, min: 0, max: 0 }, "en").text)).toBe("€0");
  });

  it("unified template in Spanish: Itaca, Mislata and box office", () => {
    setLanguage("es", { storage: null });
    const itaca = formatPrice({ ...base, min: 19.8, max: null }, "es");
    expect(flat(itaca.text)).toBe("Desde 19,80 \u20ac");
    expect(itaca.feesText).toBeNull();
    const mislata = formatPrice({ ...base, min: 15, max: 15, fees_included: false }, "es");
    expect(flat(mislata.text)).toBe("15 \u20ac");
    expect(mislata.feesText).toBe("+ gastos de gesti\u00f3n");
    const door = formatPrice({ ...base, min: 18, max: 25, fees_included: true, door_min: 22 }, "es");
    expect(door.doorText).toContain("22");
    expect(flat(door.text)).toBe("18 \u20ac \u2013 25 \u20ac");
  });
});
