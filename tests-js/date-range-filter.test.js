import { describe, expect, it } from "vitest";
import { daysWithConcerts, monthRange, overlaps, pickDay, presetRange, rangeLabel } from "../web/src/date-range.js";

const range = (from, to) => ({ from, to });

describe("presetRange", () => {
  it("weekend on Monday, Friday, Saturday and Sunday", () => {
    expect(presetRange("weekend", "2026-12-07")).toEqual(range("2026-12-11", "2026-12-13"));
    expect(presetRange("weekend", "2026-12-11")).toEqual(range("2026-12-11", "2026-12-13"));
    expect(presetRange("weekend", "2026-12-12")).toEqual(range("2026-12-12", "2026-12-13"));
    expect(presetRange("weekend", "2026-12-13")).toEqual(range("2026-12-13", "2026-12-13"));
  });
  it("the other shortcuts", () => {
    expect(presetRange("any", "2026-12-07")).toBeNull();
    expect(presetRange("today", "2026-12-07")).toEqual(range("2026-12-07", "2026-12-07"));
    expect(presetRange("7d", "2026-12-07").to).toBe("2026-12-13");
    expect(presetRange("30d", "2026-12-07").to).toBe("2027-01-05");
    expect(presetRange("3m", "2026-12-07").to).toBe("2027-03-06");
  });
});

describe("pickDay", () => {
  it("starts, closes in either order and starts again", () => {
    const first = pickDay({}, "2027-01-20");
    expect(first).toEqual({ from: "2027-01-20", to: "2027-01-20", pending: true });
    const second = pickDay(first, "2027-01-10");
    expect(second).toEqual({ from: "2027-01-10", to: "2027-01-20", pending: false });
    expect(pickDay(second, "2027-02-01")).toEqual({ from: "2027-02-01", to: "2027-02-01", pending: true });
    expect(pickDay(first, "2027-01-20").pending).toBe(false);
  });
});

describe("month, label and overlap", () => {
  it("whole month, from today in the current one", () => {
    expect(monthRange("2027-01", "2026-12-07")).toEqual(range("2027-01-01", "2027-01-31"));
    expect(monthRange("2026-12", "2026-12-07")).toEqual(range("2026-12-07", "2026-12-31"));
  });
  it("labels", () => {
    expect(rangeLabel("", "", "es", "x")).toBe("x");
    expect(rangeLabel("2026-12-12", "2026-12-12")).toBe("12 dic");
    expect(rangeLabel("2027-01-10", "2027-02-15")).toBe("10 ene – 15 feb");
  });
  it("a festival matches with any of its days and marks all of them", () => {
    const festival = { date: "2027-06-10", dateEnd: "2027-06-12" };
    expect(overlaps(festival, "2027-06-12", "2027-06-20")).toBe(true);
    expect(overlaps(festival, "2027-06-13", "2027-06-20")).toBe(false);
    expect([...daysWithConcerts([festival])]).toEqual(["2027-06-10", "2027-06-11", "2027-06-12"]);
  });
});
