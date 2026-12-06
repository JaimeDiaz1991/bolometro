import { describe, expect, it } from "vitest";
import { bandsWithConcerts, bandsWithStyle, filterConcerts, filterOptions, hasFilters, readFilters, sanitizeFilters, writeFilters } from "../web/src/filters.js";

const concerts = [
  { date: "2027-03-05", city: "Burgos" },
  { date: "2027-03-20", city: "Bilbao" },
  { date: "2027-04-02", city: "Burgos" },
  { date: "2027-01-10", city: "Madrid" },
];

describe("readFilters", () => {
  it("reads city and month", () => {
    expect(readFilters("?ciudad=Burgos&mes=2027-03")).toEqual({ city: "Burgos", style: "", from: "2027-03-01", to: "2027-03-31" });
  });
  it("decodes %20 and accents", () => {
    expect(readFilters("?ciudad=San%20Sebasti%C3%A1n").city).toBe("San Sebasti\u00e1n");
  });
  it("returns empty values without params", () => {
    expect(readFilters("")).toEqual({ city: "", style: "" });
  });
  it("uses the first of duplicated params", () => {
    expect(readFilters("?ciudad=A&ciudad=B").city).toBe("A");
  });
  it("reads from/to and converts the old ?mes= and ?month=", () => {
    expect(readFilters("?from=2027-03-01&to=2027-03-05")).toMatchObject({ from: "2027-03-01", to: "2027-03-05" });
    for (const q of ["?mes=2027-02", "?month=2027-02"]) expect(readFilters(q)).toMatchObject({ from: "2027-02-01", to: "2027-02-28" });
    expect(readFilters("?mes=marzo").from).toBeUndefined();
    expect(readFilters("?mes=2027-13").from).toBeUndefined();
  });
});

describe("writeFilters", () => {
  it("is empty without filters", () => {
    expect(writeFilters({ city: "" })).toBe("");
  });
  it("encodes values", () => {
    expect(writeFilters({ city: "San Sebasti\u00e1n", from: "2027-03-01", to: "2027-03-31" }))
      .toBe("?ciudad=San+Sebasti%C3%A1n&from=2027-03-01&to=2027-03-31");
  });
  it("round-trips", () => {
    const f = { city: "A&B=c", style: "" };
    expect(readFilters(writeFilters(f))).toEqual(f);
  });
});

describe("filterConcerts", () => {
  it("filters by city", () => {
    expect(filterConcerts(concerts, { city: "Burgos" })).toHaveLength(2);
  });
  it("filters by month", () => {
    expect(filterConcerts(concerts, { city: "", from: "2027-03-01", to: "2027-03-31" })).toHaveLength(2);
  });
  it("filters by both", () => {
    expect(filterConcerts(concerts, { city: "Burgos", from: "2027-04-01", to: "2027-04-30" })).toEqual([concerts[2]]);
  });
  it("returns everything without filters", () => {
    expect(filterConcerts(concerts, { city: "" })).toHaveLength(4);
  });
});

describe("filterOptions", () => {
  it("returns sorted unique cities", () => {
    expect(filterOptions(concerts)).toEqual({
      cities: ["Bilbao", "Burgos", "Madrid"],
      metro: [],
      places: [],
    });
  });
});

describe("areas (BOLO-58)", () => {
  const list = [
    { date: "2027-01-01", city: "Barcelona" },
    { date: "2027-01-02", city: "L'Hospitalet de Llobregat (Barcelona)", area: "Barcelona" },
    { date: "2027-01-03", city: "\u00c1lava" },
    { date: "2027-01-04", city: "Zaragoza" },
  ];
  it("options are areas, sorted in Spanish, and metro lists the grouping ones", () => {
    const o = filterOptions(list);
    expect(o.cities).toEqual(["\u00c1lava", "Barcelona", "Zaragoza"]);
    expect(o.metro).toEqual(["Barcelona"]);
  });
  it("an area with a single municipality equal to it is not metro", () => {
    expect(filterOptions([{ date: "2027-01-01", city: "Barcelona", area: "Barcelona" }]).metro).toEqual([]);
  });
  it("filterConcerts groups municipalities by area", () => {
    expect(filterConcerts(list, { city: "Barcelona" })).toHaveLength(2);
  });
});

describe("sanitizeFilters", () => {
  const options = filterOptions(concerts);
  const today = "2027-03-10";
  it("drops values missing from the data and impossible, incomplete, inverted or past ranges", () => {
    for (const [from, to] of [["2027-02-30", "2027-04-01"], ["2027-04-01", ""], ["2027-05-01", "2027-04-01"], ["2027-01-01", "2027-03-09"], ["x", "y"]]) {
      expect(sanitizeFilters({ city: "Lugo", from, to }, { ...options, today })).toEqual({ city: "", style: "" });
    }
  });
  it("keeps valid values, matching case-insensitively, and clips a past start", () => {
    expect(sanitizeFilters({ city: "burgos", from: "2027-03-01", to: "2030-01-01" }, { ...options, today }))
      .toEqual({ city: "Burgos", style: "", from: today, to: "2030-01-01" });
  });
});

describe("style filter", () => {
  it("reads and writes ?estilo= and ignores malformed slugs", () => {
    expect(readFilters("?estilo=punk&ciudad=Burgos")).toEqual({ city: "Burgos", style: "punk" });
    expect(readFilters("?estilo=<b>")).toEqual({ city: "", style: "" });
    expect(writeFilters({ city: "", style: "punk" })).toBe("?estilo=punk");
    expect(hasFilters({ city: "", style: "punk" })).toBe(true);
  });
  it("filterConcerts ignores the style (the server resolves it)", () => {
    expect(filterConcerts(concerts, { city: "", style: "punk" })).toHaveLength(concerts.length);
  });
  it("sanitizeFilters drops an unknown style", () => {
    const options = { ...filterOptions(concerts), styles: ["punk"] };
    expect(sanitizeFilters({ city: "", style: "punk" }, options).style).toBe("punk");
    expect(sanitizeFilters({ city: "", style: "zzz" }, options).style).toBe("");
  });
});

describe("bandsWithStyle", () => {
  const styles = [{ slug: "rock" }, { slug: "punk", parent: "rock" }, { slug: "pop" }];
  const bands = [
    { slug: "a", styles: { primary: "punk", secondary: [] } },
    { slug: "b", styles: { primary: "pop", secondary: ["rock"] } },
    { slug: "c", styles: { primary: "pop", secondary: [] } },
  ];
  it("includes descendants and secondary styles", () => {
    expect(bandsWithStyle(bands, styles, "rock").map((b) => b.slug)).toEqual(["a", "b"]);
    expect(bandsWithStyle(bands, styles, "punk").map((b) => b.slug)).toEqual(["a"]);
  });
  it("without style returns all", () => {
    expect(bandsWithStyle(bands, styles, "")).toHaveLength(3);
  });
});

describe("favorites filter", () => {
  it("reads and writes ?fav=1 and keeps the old shape without it", () => {
    expect(readFilters("?fav=1")).toEqual({ city: "", style: "", onlyFavorites: true });
    expect(readFilters("?fav=0").onlyFavorites).toBeUndefined();
    expect(writeFilters({ city: "", style: "", onlyFavorites: true })).toBe("?fav=1");
    expect(hasFilters({ city: "", style: "", onlyFavorites: true })).toBe(true);
  });
  it("filterConcerts keeps only the concerts of favorite slugs", () => {
    const list = [{ date: "2027-01-01", city: "A", bandSlug: "x" }, { date: "2027-01-02", city: "A", bandSlug: "y" }];
    expect(filterConcerts(list, { onlyFavorites: true }, ["x"])).toEqual([list[0]]);
    expect(filterConcerts(list, { onlyFavorites: true }, [])).toEqual([]);
    expect(filterConcerts(list, {}, ["x"])).toHaveLength(2);
  });
  it("sanitizeFilters keeps onlyFavorites", () => {
    const options = { ...filterOptions(concerts), styles: [] };
    expect(sanitizeFilters({ city: "", style: "", onlyFavorites: true }, options).onlyFavorites).toBe(true);
  });
});

describe("b\u00fasqueda q (BOLO-73)", () => {
  it("reads and writes q", async () => {
    const f = await import("../web/src/filters.js");
    expect(f.readFilters("?q=bolo").q).toBe("bolo");
    expect("q" in f.readFilters("?ciudad=Burgos")).toBe(false);
    expect(f.writeFilters({ city: "", style: "", q: "bolo" })).toBe("?q=bolo");
    expect(f.hasFilters({ city: "", style: "", q: "x" })).toBe(true);
    expect(f.sanitizeFilters({ q: "x" }, { cities: [] }).q).toBe("x");
  });
  it("filterConcerts combines q with city", async () => {
    const f = await import("../web/src/filters.js");
    const cs = [{ artist: "Uno", city: "Burgos", date: "2027-03-01" }, { artist: "Uno", city: "Bilbao", date: "2027-03-01" },
      { artist: "Dos", city: "Burgos", date: "2027-03-01" }];
    expect(f.filterConcerts(cs, { city: "Burgos", q: "uno" })).toHaveLength(1);
  });
});

describe("bandsWithConcerts", () => {
  const bands = [{ slug: "a" }, { slug: "b" }, { slug: "c" }];
  it("keeps the bands with concerts, in the order of bands", () => {
    expect(bandsWithConcerts(bands, [{ bandSlug: "c" }, { bandSlug: "a" }, { bandSlug: "c" }]).map((b) => b.slug)).toEqual(["a", "c"]);
  });
  it("returns [] without concerts and ignores null or unknown slugs", () => {
    expect(bandsWithConcerts(bands, [])).toEqual([]);
    expect(bandsWithConcerts(bands, [{ bandSlug: null }, { bandSlug: "zzz" }, {}])).toEqual([]);
  });
});
