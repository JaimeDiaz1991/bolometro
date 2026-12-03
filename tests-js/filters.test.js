import { describe, expect, it } from "vitest";
import { filterConcerts, filterOptions, readFilters, sanitizeFilters, writeFilters } from "../web/src/filters.js";

const concerts = [
  { date: "2027-03-05", city: "Burgos" },
  { date: "2027-03-20", city: "Bilbao" },
  { date: "2027-04-02", city: "Burgos" },
  { date: "2027-01-10", city: "Madrid" },
];

describe("readFilters", () => {
  it("reads city and month", () => {
    expect(readFilters("?ciudad=Burgos&mes=2027-03")).toEqual({ city: "Burgos", month: "2027-03" });
  });
  it("decodes %20 and accents", () => {
    expect(readFilters("?ciudad=San%20Sebasti%C3%A1n").city).toBe("San Sebasti\u00e1n");
  });
  it("returns empty values without params", () => {
    expect(readFilters("")).toEqual({ city: "", month: "" });
  });
  it("uses the first of duplicated params", () => {
    expect(readFilters("?ciudad=A&ciudad=B").city).toBe("A");
  });
  it("ignores a malformed month", () => {
    expect(readFilters("?mes=marzo").month).toBe("");
    expect(readFilters("?mes=2027-13").month).toBe("");
  });
});

describe("writeFilters", () => {
  it("is empty without filters", () => {
    expect(writeFilters({ city: "", month: "" })).toBe("");
  });
  it("encodes values", () => {
    expect(writeFilters({ city: "San Sebasti\u00e1n", month: "2027-03" }))
      .toBe("?ciudad=San+Sebasti%C3%A1n&mes=2027-03");
  });
  it("round-trips", () => {
    const f = { city: "A&B=c", month: "" };
    expect(readFilters(writeFilters(f))).toEqual(f);
  });
});

describe("filterConcerts", () => {
  it("filters by city", () => {
    expect(filterConcerts(concerts, { city: "Burgos", month: "" })).toHaveLength(2);
  });
  it("filters by month", () => {
    expect(filterConcerts(concerts, { city: "", month: "2027-03" })).toHaveLength(2);
  });
  it("filters by both", () => {
    expect(filterConcerts(concerts, { city: "Burgos", month: "2027-04" })).toEqual([concerts[2]]);
  });
  it("returns everything without filters", () => {
    expect(filterConcerts(concerts, { city: "", month: "" })).toHaveLength(4);
  });
});

describe("filterOptions", () => {
  it("returns sorted unique cities and months", () => {
    expect(filterOptions(concerts)).toEqual({
      cities: ["Bilbao", "Burgos", "Madrid"],
      months: ["2027-01", "2027-03", "2027-04"],
    });
  });
});

describe("sanitizeFilters", () => {
  const options = filterOptions(concerts);
  it("drops values missing from the data", () => {
    expect(sanitizeFilters({ city: "Lugo", month: "2030-01" }, options)).toEqual({ city: "", month: "" });
  });
  it("keeps valid values, matching case-insensitively", () => {
    expect(sanitizeFilters({ city: "burgos", month: "2027-03" }, options)).toEqual({ city: "Burgos", month: "2027-03" });
  });
});
