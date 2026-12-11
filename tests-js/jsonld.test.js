// worker/jsonld.js: MusicEvent + Offer from a sanitized concert.
import { describe, expect, it } from "vitest";
import { buildMusicEvent, jsonLdScript } from "../worker/jsonld.js";
import { sanitizeConcert } from "../worker/concerts.js";
import { assignConcertSlugs } from "../worker/concert-slug.js";
import { bands } from "../worker/data-index.generated.js";

const ORIGIN = "https://bolometro.example";
const TODAY = "2026-12-04";
const base = {
  slug: "itaca-band-burgos-anden-56-2027-02-05",
  band: { slug: "itaca-band", name: "Itaca Band" },
  date: "2027-02-05", time: "21:00", doors: null, city: "Burgos", venue: "And\u00e9n 56",
  ticket_url: "https://tickets.example/x", status: null, ticket_check: null,
  price: { min: 20, max: null, currency: "EUR", fees_included: true, door_min: null, fees: null, source: "https://tickets.example/x", checked_on: "2026-12-01" },
};
const build = (over = {}) => buildMusicEvent({ ...base, ...over }, { origin: ORIGIN, today: TODAY });

describe("buildMusicEvent", () => {
  it("1. fresh verified price: price, priceCurrency, InStock and url", () => {
    const e = build();
    expect(e["@type"]).toBe("MusicEvent");
    expect(e.url).toBe(`${ORIGIN}/conciertos/${base.slug}`);
    expect(e.offers).toMatchObject({ "@type": "Offer", url: base.ticket_url, price: 20, priceCurrency: "EUR", availability: "https://schema.org/InStock" });
  });

  it("2. no verified price: offers without price or priceCurrency (never 0)", () => {
    const casos = [
      { price: null },
      { price: { ...base.price, checked_on: "2026-11-01" } }, // stale
      { price: { ...base.price, source: "http://x" } }, // no https source -> normalizePrice drops it
    ];
    for (const over of casos) {
      const e = build(over);
      expect(e.offers.url).toBe(base.ticket_url);
      expect(e.offers).not.toHaveProperty("price");
      expect(e.offers).not.toHaveProperty("priceCurrency");
    }
  });

  it("no ticket link (broken ticket_check): no offers", () => {
    const c = sanitizeConcert({ ...base, ticket_check: { state: "mismatch", checked_on: "2026-12-01", source: "https://x.example" } });
    expect(buildMusicEvent({ ...c, slug: base.slug }, { origin: ORIGIN, today: TODAY })).not.toHaveProperty("offers");
  });

  it("3. sold out (Lagwagon Madrid 2027-02-20 from data/): SoldOut", () => {
    const band = bands.find((b) => b.slug === "lagwagon");
    const c = assignConcertSlugs(band).find((x) => x.date === "2027-02-20" && x.city === "Madrid");
    const e = buildMusicEvent({ ...sanitizeConcert(c), slug: c.slug, band: { slug: band.slug, name: band.name } }, { origin: ORIGIN, today: TODAY });
    expect(e.offers.availability).toBe("https://schema.org/SoldOut");
  });

  it("price range: AggregateOffer", () => {
    const e = build({ price: { ...base.price, min: 20, max: 30 } });
    expect(e.offers).toMatchObject({ "@type": "AggregateOffer", lowPrice: 20, highPrice: 30, priceCurrency: "EUR" });
  });

  it("BOLO-75: venue_changed and confirmed stay EventScheduled (with offers)", () => {
    for (const status of ["venue_changed", "confirmed"]) {
      const e = build({ status, ...(status === "venue_changed" && { previous_venue: "Sala Vieja" }) });
      expect(e.eventStatus).toBe("https://schema.org/EventScheduled");
      expect(e.offers.url).toBe(base.ticket_url);
    }
  });

  it("free: price 0", () => {
    expect(build({ status: "free", price: null }).offers.price).toBe(0);
  });

  it("Madrid offset: +01:00 in winter and +02:00 in summer", () => {
    expect(build().startDate).toBe("2027-02-05T21:00:00+01:00");
    expect(build({ date: "2027-07-10" }).startDate).toBe("2027-07-10T21:00:00+02:00");
  });

  it("DST change: 2027-03-28 03:00 is already +02:00, 01:00 is +01:00", () => {
    expect(build({ date: "2027-03-28", time: "01:00" }).startDate).toBe("2027-03-28T01:00:00+01:00");
    expect(build({ date: "2027-03-28", time: "03:00" }).startDate).toBe("2027-03-28T03:00:00+02:00");
  });

  it("no time: date only; doorTime only with doors", () => {
    const e = build({ time: null });
    expect(e.startDate).toBe("2027-02-05");
    expect(e).not.toHaveProperty("doorTime");
    expect(build({ doors: "20:00" }).doorTime).toBe("2027-02-05T20:00:00+01:00");
  });

  it("cancelled/postponed: right status and no offers", () => {
    const c = build({ status: "cancelled" });
    expect(c.eventStatus).toBe("https://schema.org/EventCancelled");
    expect(c).not.toHaveProperty("offers");
    const p = build({ status: "postponed" });
    expect(p.eventStatus).toBe("https://schema.org/EventPostponed");
    expect(p).not.toHaveProperty("offers");
    expect(build().eventStatus).toBe("https://schema.org/EventScheduled");
    expect(build({ status: "sold_out" }).eventStatus).toBe("https://schema.org/EventScheduled");
  });

  it("location, performer and Google required fields", () => {
    const e = build();
    expect(e.location["@type"]).toBe("Place");
    expect(e.location.address["@type"]).toBe("PostalAddress");
    expect(e.location.address).toMatchObject({ addressLocality: "Burgos", addressCountry: "ES" });
    expect(e.performer).toMatchObject({ "@type": "MusicGroup", name: "Itaca Band", url: `${ORIGIN}/bands/itaca-band` });
    for (const k of ["name", "startDate", "location"]) expect(e[k]).toBeTruthy();
  });

  it("every real concert produces name, startDate and location", () => {
    for (const b of bands) for (const c of assignConcertSlugs(b)) {
      const e = buildMusicEvent({ ...sanitizeConcert(c), slug: c.slug, band: { slug: b.slug, name: b.name } }, { origin: ORIGIN, today: TODAY });
      expect(e.name && e.startDate && e.location.name).toBeTruthy();
    }
  });
});

describe("jsonLdScript", () => {
  it("malicious data cannot close </script>", () => {
    const tag = jsonLdScript(build({ venue: "</script><script>alert(1)</script>" }));
    expect(tag.startsWith('<script type="application/ld+json">')).toBe(true);
    expect(tag.slice(1, -9)).not.toContain("</script");
    const body = tag.replace(/^<script[^>]*>/, "").replace(/<\/script>$/, "");
    expect(JSON.parse(body).location.name).toContain("</script>");
  });
});

// BOLO-151: ItemList de la agenda de ventas
import { buildItemList } from "../worker/jsonld.js";
describe("buildItemList", () => {
  const ev = { ...base, status: "scheduled", ticket_url: "https://t.example/e", sale: { onSaleAt: "2026-12-10T10:00" } };
  it("ItemList de MusicEvent con offers.validFrom del hito", () => {
    const list = buildItemList([{ concert: ev, opensAt: "2026-12-10T10:00" }], { origin: ORIGIN, today: TODAY });
    expect(list["@type"]).toBe("ItemList");
    expect(list.itemListElement[0].position).toBe(1);
    const item = list.itemListElement[0].item;
    expect(item["@type"]).toBe("MusicEvent");
    expect([item.offers].flat()[0].validFrom).toBe("2026-12-10T10:00:00+01:00");
  });
  it("vacio y limite de 20", () => {
    expect(buildItemList([], { origin: ORIGIN, today: TODAY }).itemListElement).toEqual([]);
    const many = Array.from({ length: 25 }, () => ({ concert: ev, opensAt: "2026-12-10T10:00" }));
    expect(buildItemList(many, { origin: ORIGIN, today: TODAY }).itemListElement).toHaveLength(20);
  });
});
