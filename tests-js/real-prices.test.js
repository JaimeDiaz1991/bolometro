// BOLO-82: the real data shows a price (not "Precio por confirmar") in the concerts whose ticketing publishes it.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { concertsResponse } from "../worker/concerts.js";

const band = (slug) => JSON.parse(readFileSync(new URL(`../data/bands/${slug}.json`, import.meta.url), "utf8"));
const NOT_PRICED = { ginebras: ["Santiago de Compostela"] } // sin precio publicado por sala ni promotor (BOLO-83);

describe("real prices (BOLO-82)", () => {
  for (const slug of ["lagwagon", "talco", "ginebras"]) {
    it(`${slug}: concerts with a ticket_url expose a price through the API`, () => {
      const data = band(slug);
      const res = concertsResponse(data, "2026-12-04");
      const withUrl = res.concerts.filter((c) => c.ticket_url);
      expect(withUrl.length).toBeGreaterThan(0);
      for (const c of withUrl.filter((x) => !(NOT_PRICED[slug] ?? []).includes(x.city))) expect(c.price, `${slug} ${c.date} ${c.city}`).not.toBeNull();
      for (const c of res.concerts.filter((x) => (NOT_PRICED[slug] ?? []).includes(x.city))) expect(c.price).toBeNull();
    });
  }

  it("exposes price.fees", () => {
    const res = concertsResponse(band("lagwagon"), "2026-12-04");
    expect(res.concerts[0].price).toMatchObject({ min: 30, max: 30, fees_included: false, fees: 3 });
  });
});
