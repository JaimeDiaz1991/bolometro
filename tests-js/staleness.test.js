import { describe, expect, it } from "vitest";
import { STALE_AFTER_DAYS, staleness } from "../web/src/staleness.js";
import { todayMadrid } from "../web/src/format.js";

const TODAY = "2027-03-01";
const ago = (n) => new Date(Date.parse(`${TODAY}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

describe("staleness", () => {
  it("default threshold is 14 days", () => expect(STALE_AFTER_DAYS).toBe(14));
  it("today, the threshold itself: no notice", () => {
    expect(staleness(TODAY, TODAY)).toBeNull();
    expect(staleness(ago(14), TODAY)).toBeNull();
  });
  it("threshold + 1: notice (2 weeks)", () => expect(staleness(ago(15), TODAY)).toEqual({ unit: "week", count: 2 }));
  it("weeks round down", () => {
    expect(staleness(ago(21), TODAY)).toEqual({ unit: "week", count: 3 });
    expect(staleness(ago(27), TODAY)).toEqual({ unit: "week", count: 3 });
  });
  it("one week with a custom threshold; days with a small threshold", () => {
    expect(staleness(ago(7), TODAY, 3)).toEqual({ unit: "day", count: 7 });
    expect(staleness(ago(14), TODAY, 3)).toEqual({ unit: "week", count: 2 });
    expect(staleness(ago(5), TODAY, 3)).toEqual({ unit: "day", count: 5 });
    expect(staleness(ago(1), TODAY, 0)).toEqual({ unit: "day", count: 1 });
  });
  it("months from 60 days", () => {
    expect(staleness(ago(59), TODAY)).toEqual({ unit: "week", count: 8 });
    expect(staleness(ago(60), TODAY)).toEqual({ unit: "month", count: 2 });
    expect(staleness(ago(75), TODAY)).toEqual({ unit: "month", count: 2 });
  });
  it("future, missing or invalid: null", () => {
    expect(staleness(ago(-5), TODAY)).toBeNull();
    for (const v of [null, undefined, "", "2027/01/01", "hola", "2027-1-1", 20270101]) expect(staleness(v, TODAY)).toBeNull();
  });
  it("uses today in Europe/Madrid", () => {
    const today = todayMadrid(new Date("2026-12-31T23:30:00Z"));
    expect(today).toBe("2027-01-01");
    expect(staleness("2026-12-17", today)).toEqual({ unit: "week", count: 2 });
    expect(staleness("2026-12-17", "2026-12-31")).toBeNull();
  });
});
