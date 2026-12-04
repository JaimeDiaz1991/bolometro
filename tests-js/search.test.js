import { describe, expect, it } from "vitest";
import { buildIndex, matchesQuery, normalize, readQuery, search } from "../web/src/search.js";

const concerts = [
  { artist: "Bol\u00f3metro", bandSlug: "bolometro", venue: "Sala Estraperlo", city: "Badalona" },
  { artist: "Bol\u00f3metro", bandSlug: "bolometro", venue: "Sala Estraperlo", city: "Badalona" },
  { artist: "Los \u00d1and\u00faes", bandSlug: "nandues", venue: "La Boite", city: "L'Hospitalet", area: "Barcelona" },
  { artist: "Rebolo", bandSlug: "rebolo", venue: "Sala Bolo", city: "Burgos" },
];
const index = buildIndex(concerts, [{ slug: "sin-fecha", name: "Sin Fecha" }]);

describe("search", () => {
  it("normalize quita tildes y may\u00fasculas", () => {
    expect(normalize("  Bol\u00d3metro   \u00d1u ")).toBe("bolometro nu");
  });
  it("deduplica y a\u00f1ade grupos sin concierto", () => {
    expect(index.filter((e) => e.label === "Sala Estraperlo")).toHaveLength(1);
    expect(index.filter((e) => e.type === "band" && e.label === "Bol\u00f3metro")).toHaveLength(1);
    expect(index.some((e) => e.slug === "sin-fecha")).toBe(true);
    expect(index.some((e) => e.type === "city" && e.label === "Barcelona")).toBe(true);
  });
  it("ignora tildes y may\u00fasculas, y la \u00f1", () => {
    expect(search(index, "BOLOMETRO")[0]).toMatchObject({ type: "band", slug: "bolometro" });
    expect(search(index, "nandu")[0].slug).toBe("nandues");
  });
  it("word prefix before substring", () => {
    const labels = search(index, "bolo").map((e) => e.label);
    expect(labels.indexOf("Bol\u00f3metro")).toBeLessThan(labels.indexOf("Rebolo"));
  });
  it("l\u00edmite y consulta corta", () => {
    expect(search(index, "a", 8)).toEqual([]);
    expect(search(index, "sal", 1)).toHaveLength(1);
  });
  it("matchesQuery mira grupo, sala, ciudad y \u00e1rea", () => {
    expect(matchesQuery(concerts[2], "barcelona")).toBe(true);
    expect(matchesQuery(concerts[2], "BOITE")).toBe(true);
    expect(matchesQuery(concerts[3], "badalona")).toBe(false);
    expect(matchesQuery(concerts[3], "")).toBe(true);
  });
  it("readQuery trims and caps", () => {
    expect(readQuery("?q=%20hola%20")).toBe("hola");
    expect(readQuery("?q=" + "a".repeat(200))).toHaveLength(80);
    expect(readQuery("")).toBe("");
  });
});
