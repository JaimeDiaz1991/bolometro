// Integration of "near me" in the filters (BOLO-74): URL, filtering, sanitizing.
import { afterEach, describe, expect, it } from "vitest";
import { filterConcerts, filterOptions, hasFilters, NO_FILTERS, readFilters, sanitizeFilters, writeFilters } from "../web/src/filters.js";
import { setUserPosition } from "../web/src/nearby.js";

const c = (city, lat, lon, extra = {}) => ({ date: "2027-03-01", city, lat, lon, venue: "V", artist: "A", bandSlug: "a", ...extra });
const list = [c("Madrid", 40.4168, -3.7038), c("Toledo", 39.8628, -4.0273), c("Burgos", 42.3439, -3.697), c("Sin", null, null)];
afterEach(() => setUserPosition(null));

describe("near in the URL", () => {
  it("round trip", () => {
    const f = readFilters("?near=Madrid&r=25&view=map");
    expect(f.near).toEqual({ city: "Madrid", radius: 25 });
    expect(f.view).toBe("map");
    expect(writeFilters(f)).toBe("?near=Madrid&r=25&view=map");
  });
  it("the geolocation never reaches the URL", () => {
    expect(writeFilters({ ...NO_FILTERS, near: { geo: true, radius: 50 } })).toBe("");
  });
  it("is a filter but the view is not", () => {
    expect(hasFilters({ ...NO_FILTERS, near: { city: "Madrid", radius: 50 } })).toBe(true);
    expect(hasFilters({ ...NO_FILTERS, view: "map" })).toBe(false);
  });
});

describe("filterConcerts with near", () => {
  it("filters by radius from a city", () => {
    const got = (radius) => filterConcerts(list, { ...NO_FILTERS, near: { city: "Madrid", radius } }).map((x) => x.city);
    expect(got(25)).toEqual(["Madrid"]);
    expect(got(100)).toEqual(["Madrid", "Toledo"]);
  });
  it("filters from the in-memory position", () => {
    setUserPosition({ lat: 39.87, lon: -4.03 });
    expect(filterConcerts(list, { ...NO_FILTERS, near: { geo: true, radius: 25 } }).map((x) => x.city)).toEqual(["Toledo"]);
  });
  it("without filters everything stays, including concerts without coordinates", () => {
    expect(filterConcerts(list, NO_FILTERS)).toHaveLength(4);
  });
});

describe("sanitizeFilters with near", () => {
  const options = { ...filterOptions(list), styles: undefined };
  it("keeps a known city (ignoring case), drops unknown ones and cities without coordinates", () => {
    expect(sanitizeFilters({ ...NO_FILTERS, near: { city: "madrid", radius: 25 } }, options).near).toEqual({ city: "Madrid", radius: 25 });
    expect(sanitizeFilters({ ...NO_FILTERS, near: { city: "Nowhere", radius: 25 } }, options).near).toBeUndefined();
    expect(sanitizeFilters({ ...NO_FILTERS, near: { city: "Sin", radius: 25 } }, options).near).toBeUndefined();
  });
  it("geolocation needs the position in memory", () => {
    expect(sanitizeFilters({ ...NO_FILTERS, near: { geo: true, radius: 50 } }, options).near).toBeUndefined();
    setUserPosition({ lat: 40, lon: -3 });
    expect(sanitizeFilters({ ...NO_FILTERS, near: { geo: true, radius: 50 } }, options).near).toEqual({ geo: true, radius: 50 });
  });
});
