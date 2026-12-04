// worker/concert-slug.js: unique, stable slug per concert.
import { describe, expect, it } from "vitest";
import { assignConcertSlugs, concertSlug, slugify } from "../worker/concert-slug.js";
import { bands } from "../worker/data-index.generated.js";

const band = { slug: "itaca-band", name: "Itaca Band" };
const concert = { date: "2027-02-05", city: "Burgos", venue: "And\u00e9n 56" };

describe("slugify", () => {
  it("strips accents, enye and symbols", () => {
    expect(slugify("And\u00e9n 56")).toBe("anden-56");
    expect(slugify("A Coru\u00f1a")).toBe("a-coruna");
    expect(slugify("  Sala \u00d1 & Co. (Club)!  ")).toBe("sala-n-co-club");
  });
});

describe("concertSlug", () => {
  it("format band-city-venue-date", () => {
    expect(concertSlug(band, concert)).toBe("itaca-band-burgos-anden-56-2027-02-05");
  });
});

describe("assignConcertSlugs", () => {
  it("collision: suffix by time order, the first one has none", () => {
    const b = { ...band, concerts: [
      { ...concert, time: "22:00" },
      { ...concert, time: "18:00" },
      { ...concert, time: null },
    ] };
    const slugs = assignConcertSlugs(b).map((c) => c.slug);
    const base = "itaca-band-burgos-anden-56-2027-02-05";
    // 22:00 -> -2, 18:00 -> base, no time -> -3
    expect(slugs).toEqual([`${base}-2`, base, `${base}-3`]);
    expect(new Set(slugs).size).toBe(3);
  });

  it("does not depend on the JSON order", () => {
    const a = { ...concert, date: "2027-03-01" };
    const one = assignConcertSlugs({ ...band, concerts: [concert, a] });
    const two = assignConcertSlugs({ ...band, concerts: [a, concert] });
    const map = (l) => Object.fromEntries(l.map((c) => [c.date, c.slug]));
    expect(map(one)).toEqual(map(two));
  });

  it("real slugs match the pattern and are unique", () => {
    const all = bands.flatMap((b) => assignConcertSlugs(b).map((c) => c.slug));
    expect(all.length).toBeGreaterThan(0);
    for (const s of all) expect(s).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(new Set(all).size).toBe(all.length);
  });
});
