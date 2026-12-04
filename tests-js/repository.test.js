// Repository layer with multi-band fixtures (independent of data/).
import { describe, expect, it } from "vitest";
import { createRepository } from "../worker/repository.js";

const styles = [
  { slug: "rock", name: { es: "Rock", en: "Rock" } },
  { slug: "punk", name: { es: "Punk", en: "Punk" }, parent: "rock" },
  { slug: "metal", name: { es: "Metal", en: "Metal" }, parent: "rock" },
  { slug: "reggae", name: { es: "Reggae", en: "Reggae" } },
];
const c = (date, city, time = null) => ({ date, time, city, venue: "V", source: "https://x.org", checked_on: "2026-12-01" });
const bands = [
  { slug: "zeta", name: "Zeta", styles: { primary: "reggae", secondary: [] }, concerts: [c("2026-12-10", "Madrid")] },
  { slug: "alfa", name: "Alfa", styles: { primary: "punk", secondary: [] },
    concerts: [c("2026-12-01", "Past"), c("2027-01-05", "Sevilla"), c("2026-12-10", "Bilbao")] },
  { slug: "beta", name: "Beta", styles: { primary: "metal", secondary: ["reggae"] }, concerts: [c("2026-12-20", "Lugo")] },
];
const repo = createRepository({ bands, styles });

describe("repository", () => {
  it("methods return promises", () => {
    expect(repo.listBands()).toBeInstanceOf(Promise);
    expect(repo.getBand("alfa")).toBeInstanceOf(Promise);
  });

  it("listBands sorts by name and returns a summary without concerts", async () => {
    const list = await repo.listBands();
    expect(list.map((b) => b.slug)).toEqual(["alfa", "beta", "zeta"]);
    expect(list[0]).toEqual({ slug: "alfa", name: "Alfa", styles: bands[1].styles });
  });

  it("getBand returns the band or null", async () => {
    expect((await repo.getBand("beta")).name).toBe("Beta");
    expect(await repo.getBand("nope")).toBeNull();
  });

  it("listConcerts drops past concerts, sorts and adds the band", async () => {
    const list = await repo.listConcerts({ from: "2026-12-02" });
    expect(list.map((x) => x.city)).toEqual(["Bilbao", "Madrid", "Lugo", "Sevilla"]);
    expect(list[0].band).toEqual({ slug: "alfa", name: "Alfa" });
  });

  it("listConcerts filters by band", async () => {
    const list = await repo.listConcerts({ from: "2026-12-02", band: "beta" });
    expect(list.map((x) => x.city)).toEqual(["Lugo"]);
  });

  it("listConcerts filters by style, including children of a parent style", async () => {
    const reggae = await repo.listConcerts({ from: "2026-12-02", style: "reggae" });
    expect(reggae.map((x) => x.city)).toEqual(["Madrid", "Lugo"]);
    const rock = await repo.listConcerts({ from: "2026-12-02", style: "rock" });
    expect(rock.map((x) => x.city)).toEqual(["Bilbao", "Lugo", "Sevilla"]);
  });

  it("listStyles returns the catalog", async () => {
    expect(await repo.listStyles()).toEqual(styles);
  });

  it("related: score, excludes itself, top 5", async () => {
    const rel = await repo.related("beta", { today: "2026-12-02" });
    // zeta: su principal (reggae) esta en los secundarios de beta = 2; alfa no comparte nada
    expect(rel).toEqual([{ slug: "zeta", name: "Zeta", styles: bands[0].styles, score: 2, reasons: ["primary_in_secondary"] }]);
  });

  it("related of an unknown slug is null", async () => {
    expect(await repo.related("nope")).toBeNull();
  });

  it("related is limited to 5", async () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ slug: `g${i}`, name: `G${i}`, styles: { primary: "rock" } }));
    const r = createRepository({ bands: many, styles });
    expect(await r.related("g0", { today: "2026-12-02" })).toHaveLength(5);
  });
});

describe("repository by ids", () => {
  it("listConcerts filters by bandIds", async () => {
    const list = await repo.listConcerts({ from: "2026-12-01", bandIds: ["zeta", "beta"] });
    expect(list.map((x) => x.band.slug).sort()).toEqual(["beta", "zeta"]);
    expect(await repo.listConcerts({ bandIds: [] })).toEqual([]);
  });
  it("bandIds and band intersect", async () => {
    expect(await repo.listConcerts({ band: "alfa", bandIds: ["zeta"] })).toEqual([]);
  });
  it("getBands returns found in order and notFound", async () => {
    const { found, notFound } = await repo.getBands(["beta", "nope", "alfa"]);
    expect(found.map((b) => b.slug)).toEqual(["beta", "alfa"]);
    expect(notFound).toEqual(["nope"]);
  });
});
