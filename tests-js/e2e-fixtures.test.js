// BOLO-233: the synthetic data of the e2e (e2e/fixtures/data) covers what the specs need, relative to FIXED_TODAY.
import { describe, expect, it } from "vitest";
import { buildIndex } from "../scripts/build-data-index.mjs";
import { createRepository } from "../worker/repository.js";
import { sanitizeConcert } from "../worker/concerts.js";
import { FIXED_NOW, FIXED_TODAY } from "../e2e/fixtures/now.js";
import { FIXTURE_TARGETS } from "../e2e/fixtures/targets.js";

const index = buildIndex("e2e/fixtures/data");
const repository = createRepository(index);
const all = index.bands.flatMap((b) => b.concerts.map((c) => ({ ...c, band: b.slug })));
const upcoming = all.filter((c) => c.date >= FIXED_TODAY);
const urls = (v) => (typeof v === "string" ? (/^[a-z]+:\/\//.test(v) ? [v] : []) : v && typeof v === "object" ? Object.values(v).flatMap(urls) : []);

describe("e2e fixture", () => {
  it("FIXED_NOW is the morning of FIXED_TODAY in Madrid", () => {
    expect(new Date(FIXED_NOW).toLocaleDateString("en-CA", { timeZone: "Europe/Madrid" })).toBe(FIXED_TODAY);
  });

  it("1 past concert, 1 today, 2 on the weekend, at least 3 months with 3 rows each", () => {
    expect(all.filter((c) => c.date < FIXED_TODAY)).toHaveLength(1);
    expect(all.filter((c) => c.date === FIXED_TODAY)).toHaveLength(1);
    expect(all.filter((c) => ["2026-12-12", "2026-12-13"].includes(c.date))).toHaveLength(2);
    const byMonth = Object.groupBy(upcoming, (c) => c.date.slice(0, 7));
    expect(Object.keys(byMonth).length).toBeGreaterThanOrEqual(3);
    for (const [month, rows] of Object.entries(byMonth)) expect(rows.length, month).toBeGreaterThanOrEqual(3);
    // date-filter clicks the 15th of the next month
    expect(upcoming.some((c) => c.date === "2027-01-15")).toBe(true);
  });

  it("metal has no upcoming concerts; punk (with hardcore) and rock do", async () => {
    const count = async (style) => (await repository.listConcerts({ style, from: FIXED_TODAY })).length;
    expect(await count("metal")).toBe(0);
    expect(await count("punk")).toBeGreaterThan(0);
    expect(await count("hardcore")).toBeGreaterThan(0);
    expect(await count("rock")).toBeGreaterThan(0);
  });

  it("the known targets exist", async () => {
    const slugs = (await repository.listAllConcerts()).map((c) => c.slug);
    expect(slugs).toContain(FIXTURE_TARGETS.concert);
    expect(slugs).toContain(FIXTURE_TARGETS.pastConcert);
    const area = upcoming.filter((c) => (c.area ?? c.city) === FIXTURE_TARGETS.city);
    expect(new Set(area.map((c) => c.city)).size).toBe(2); // the area groups two municipalities
  });

  it("covers the sale cases: ticket_note, sold out, opening sale and a stale check", () => {
    const noLink = upcoming.filter((c) => !c.ticket_url);
    expect(noLink.length).toBeGreaterThan(0);
    for (const c of noLink) expect(c.ticket_note).toBe("not_on_sale_yet");
    expect(upcoming.some((c) => c.status === "sold_out")).toBe(true);
    expect(upcoming.some((c) => c.sale?.on_sale_at?.startsWith("2026-12-11"))).toBe(true);
    const days = (d) => (Date.parse(FIXED_TODAY) - Date.parse(d)) / 86_400_000;
    expect(upcoming.some((c) => days(c.checked_on) > 14)).toBe(true);
    expect(upcoming.some((c) => c.festival)).toBe(true);
  });

  it("every concert survives sanitizeConcert and every URL is https", () => {
    for (const c of all) {
      const clean = sanitizeConcert(c);
      if (c.price) expect(clean.price, c.date).not.toBeNull();
      if (c.sale) expect(clean.sale, c.date).not.toBeNull();
    }
    const found = [index.bands, index.festivals, index.coords].flatMap(urls);
    expect(found.length).toBeGreaterThan(0);
    for (const url of found) expect(url).toMatch(/^https:\/\//);
  });
});
