import { describe, expect, it } from "vitest";
import { daysUntil, formatDate, formatDateParts, todayMadrid } from "../web/src/format.ts";

describe("formatDate", () => {
  it("in Spanish it includes weekday, day, short month and year", () => {
    const text = formatDate("2027-01-15", "es");
    expect(text).toContain("15");
    expect(text).toContain("ene");
    expect(text).toContain("2027");
    expect(text).toContain("vie"); // 15/01/2027 is a Friday
  });

  it("does not shift the day by time zone (1 May 2027 is a Saturday)", () => {
    const text = formatDate("2027-05-01", "es");
    expect(text).toMatch(/\b1\b/);
    expect(text).toContain("may");
    expect(text).toContain("s\u00e1b");
    expect(text).not.toContain("30");
  });

  it("in English it includes weekday, short month and year, on the same day", () => {
    const text = formatDate("2027-01-15", "en");
    expect(text).toContain("Fri");
    expect(text).toContain("Jan");
    expect(text).toContain("15");
    expect(text).toContain("2027");
  });

  it("Spanish by default", () => {
    expect(formatDate("2027-01-15")).toBe(formatDate("2027-01-15", "es"));
  });
});

describe("formatDateParts", () => {
  it("es and en, without day shift", () => {
    expect(formatDateParts("2027-01-15", "es")).toEqual({ day: "15", month: "ene", weekday: "vie" });
    const en = formatDateParts("2027-01-15", "en");
    expect(en).toEqual({ day: "15", month: "Jan", weekday: "Fri" });
    expect(formatDateParts("2027-05-01", "es").day).toBe("1");
  });
});

describe("daysUntil", () => {
  it("counts whole days, across months and years", () => {
    expect(daysUntil("2027-02-01", "2027-02-01")).toBe(0);
    expect(daysUntil("2027-02-02", "2027-02-01")).toBe(1);
    expect(daysUntil("2027-03-02", "2027-02-01")).toBe(29);
    expect(daysUntil("2027-03-03", "2027-02-01")).toBe(30);
    expect(daysUntil("2027-01-02", "2026-12-31")).toBe(2);
    expect(daysUntil("2027-01-01", "2027-01-02")).toBe(-1);
  });
});

describe("todayMadrid", () => {
  it("uses the Madrid date, not the UTC one, near midnight", () => {
    expect(todayMadrid(new Date("2027-01-15T23:30:00Z"))).toBe("2027-01-16");
    expect(todayMadrid(new Date("2027-07-15T21:59:00Z"))).toBe("2027-07-15");
    expect(todayMadrid(new Date("2027-07-15T22:00:00Z"))).toBe("2027-07-16");
  });
});
