import { describe, expect, it } from "vitest";
import { formatDate } from "../web/src/format.js";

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
