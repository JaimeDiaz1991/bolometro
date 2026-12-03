import { describe, expect, it } from "vitest";
import { mapsUrl } from "../web/src/map.js";

const BASE = "https://www.google.com/maps/search/?api=1&query=";

describe("mapsUrl", () => {
  it("builds the URL from venue and city", () => {
    expect(mapsUrl({ venue: "Sala Hangar", city: "Burgos" })).toBe(`${BASE}Sala%20Hangar%2C%20Burgos`);
  });

  it("encodes special characters so they cannot break the query", () => {
    const url = mapsUrl({ venue: "Rock & Roll #1/2?", city: "A\u00f1o Nuevo" });
    expect(url.startsWith(BASE)).toBe(true);
    const query = url.slice(BASE.length);
    expect(query).not.toMatch(/[&#/? ]/);
    expect(decodeURIComponent(query)).toBe("Rock & Roll #1/2?, A\u00f1o Nuevo");
  });

  it("uses only the venue or only the city when the other is missing", () => {
    expect(mapsUrl({ venue: "Sala Hangar" })).toBe(`${BASE}Sala%20Hangar`);
    expect(mapsUrl({ city: "Burgos", venue: "  " })).toBe(`${BASE}Burgos`);
  });

  it("returns null without usable data", () => {
    expect(mapsUrl({})).toBeNull();
    expect(mapsUrl({ venue: " ", city: "" })).toBeNull();
    expect(mapsUrl({ venue: 5, city: null })).toBeNull();
    expect(mapsUrl(undefined)).toBeNull();
  });
});
