// Parity with src/venues.py: same cases, same real data.
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createCoordsLookup, missingCities, validateVenueCoords } from "../worker/venues-coords.js";
import { createRepository } from "../worker/repository.js";
import { coords as indexCoords } from "../worker/data-index.generated.js";

const SRC = "https://es.wikipedia.org/wiki/Zaragoza";
const city = (kw = {}) => ({ city: "Zaragoza", lat: 41.6488, lon: -0.8891, source: SRC, ...kw });
const doc = (...cities) => ({ updated_on: "2026-12-05", cities });

describe("validateVenueCoords", () => {
  it("accepts a valid document", () => expect(() => validateVenueCoords(doc(city()))).not.toThrow());
  it.each([
    { lat: 50 }, { lat: 10 }, { lon: 9 }, { lon: -30 }, { lat: "41.6" }, { lat: true }, { lat: 41.64881 },
    { source: "http://x.example/a" }, { source: "" }, { city: "" },
  ])("rejects %j", (patch) => expect(() => validateVenueCoords(doc(city(patch)))).toThrow());
  it("rejects duplicates, a missing key, a bad date and a bad root", () => {
    expect(() => validateVenueCoords(doc(city(), city()))).toThrow(/duplicate/);
    const { lon, ...bad } = city();
    expect(lon).toBeDefined();
    expect(() => validateVenueCoords(doc(bad))).toThrow();
    expect(() => validateVenueCoords({ updated_on: "x", cities: [] })).toThrow();
    expect(() => validateVenueCoords([])).toThrow();
  });
  it("venues need a known city and an https source", () => {
    const venue = { city: "Nowhere", venue: "Sala", lat: 41.65, lon: -0.88, source: SRC };
    expect(() => validateVenueCoords({ ...doc(city()), venues: [venue] })).toThrow();
    expect(() => validateVenueCoords({ ...doc(city()), venues: [{ ...venue, city: "Zaragoza", source: "http://x" }] })).toThrow();
    expect(() => validateVenueCoords({ ...doc(city()), venues: [{ ...venue, city: "Zaragoza" }] })).not.toThrow();
  });
});

describe("real data", () => {
  const data = JSON.parse(readFileSync("data/venues-coords.json", "utf8"));
  const bands = readdirSync("data/bands").map((f) => JSON.parse(readFileSync(`data/bands/${f}`, "utf8")));
  it("is valid and covers every city", () => {
    expect(() => validateVenueCoords(data)).not.toThrow();
    expect(missingCities(data, bands)).toEqual([]);
    expect(missingCities(doc(city()), [{ concerts: [{ city: "Zaragoza" }, { city: "Madrid" }] }])).toEqual(["Madrid"]);
  });
  it("is embedded in the generated index", () => expect(indexCoords.cities.length).toBe(data.cities.length));
});

describe("lookup and repository", () => {
  const data = { cities: [city()], venues: [{ city: "Zaragoza", venue: "Sala", lat: 41.65, lon: -0.88, source: SRC }] };
  it("prefers the venue, then the city, else null", () => {
    const find = createCoordsLookup(data);
    expect(find("Zaragoza", "Sala")).toEqual({ lat: 41.65, lon: -0.88 });
    expect(find("Zaragoza", "Otra")).toEqual({ lat: 41.6488, lon: -0.8891 });
    expect(find("Madrid", "Sala")).toBeNull();
    expect(createCoordsLookup(undefined)("a", "b")).toBeNull();
  });
  it("concerts carry lat/lon or null", async () => {
    const c = (cityName) => ({ date: "2027-01-01", city: cityName, venue: "V", source: "https://x.org", checked_on: "2026-12-01" });
    const repo = createRepository({ bands: [{ slug: "a", name: "A", concerts: [c("Zaragoza"), c("Madrid")] }], styles: [], coords: data });
    const list = await repo.listConcerts();
    expect(list.map((x) => [x.city, x.lat, x.lon])).toEqual([["Madrid", null, null], ["Zaragoza", 41.6488, -0.8891]]);
  });
});
