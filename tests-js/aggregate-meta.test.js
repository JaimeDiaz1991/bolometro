// BOLO-51: date and sources of the aggregated view.
import { describe, expect, it, vi } from "vitest";
import { aggregateMeta } from "../worker/concerts.js";
import { handle } from "../worker/index.js";
import { createRepository } from "../worker/repository.js";

describe("aggregateMeta", () => {
  it("empty: no date, no sources", () => {
    expect(aggregateMeta([])).toEqual({ updated_on: null, sources: [] });
  });
  it("oldest date and deduped, sorted union of https sources", () => {
    const r = aggregateMeta([
      { updated_on: "2026-12-03", sources: ["https://b.org", "http://x.org"] },
      { updated_on: "2026-12-01", sources: ["https://a.org", "https://b.org"] },
    ]);
    expect(r).toEqual({ updated_on: "2026-12-01", sources: ["https://a.org", "https://b.org"] });
  });
  it("ignores invalid or missing dates", () => {
    expect(aggregateMeta([{ updated_on: "bad" }, { updated_on: "2026-12-03" }, {}]).updated_on).toBe("2026-12-03");
    expect(aggregateMeta([{ updated_on: "bad" }]).updated_on).toBeNull();
  });
});

const NOW = new Date("2026-12-02T10:00:00Z");
const styles = [{ slug: "rock", parent: null }, { slug: "jazz", parent: null }];
const c = (date) => ({ date, time: null, city: "X", venue: "V", ticket_url: "https://t.org", source: "https://s.org", checked_on: "2026-12-01" });
const bands = [
  { slug: "a", name: "A", styles: { primary: "rock" }, updated_on: "2026-12-01", sources: ["https://a.org", "https://comun.org"], concerts: [c("2026-12-10")] },
  { slug: "b", name: "B", styles: { primary: "jazz" }, updated_on: "2026-12-02", sources: ["https://b.org", "https://comun.org"], concerts: [c("2026-12-11")] },
  { slug: "c", name: "C", styles: { primary: "jazz" }, updated_on: "2026-11-01", sources: ["https://c.org"], concerts: [c("2026-12-01")] },
];
const repository = createRepository({ bands, styles });
const get = async (path, headers) => {
  const env = { ASSETS: { fetch: vi.fn() } };
  return handle(new Request(`https://bolometro.example${path}`, { headers }), env, { now: NOW, repository });
};

describe("/api/concerts aggregated", () => {
  it("no filters: minimum over bands with upcoming concerts, union of sources", async () => {
    const body = await (await get("/api/concerts")).json();
    expect(body.artist).toBeNull();
    expect(body.updated_on).toBe("2026-12-01"); // c has no upcoming concerts
    expect(body.sources).toEqual(["https://a.org", "https://b.org", "https://comun.org"]);
  });
  it("style: only counts the bands of that style", async () => {
    const body = await (await get("/api/concerts?style=jazz")).json();
    expect(body.updated_on).toBe("2026-12-02");
    expect(body.sources).toEqual(["https://b.org", "https://comun.org"]);
  });
  it("two bandIds aggregate; one behaves as before", async () => {
    const two = await (await get("/api/concerts?bandIds=a,b")).json();
    expect(two.updated_on).toBe("2026-12-01");
    const one = await (await get("/api/concerts?bandIds=b")).json();
    expect(one.artist).toBe("B");
    expect(one.updated_on).toBe("2026-12-02");
  });
  it("no concerts: null and []", async () => {
    const body = await (await get("/api/concerts?bandIds=")).json();
    expect(body.updated_on).toBeNull();
    expect(body.sources).toEqual([]);
  });
  it("ETag and 304 still work", async () => {
    const res = await get("/api/concerts");
    const etag = res.headers.get("etag");
    expect(etag).toBeTruthy();
    expect((await get("/api/concerts", { "if-none-match": etag })).status).toBe(304);
  });
});
