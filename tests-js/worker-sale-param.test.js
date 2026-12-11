// BOLO-151: /api/concerts?sale=
import { describe, expect, it, vi } from "vitest";
import { handle } from "../worker/index.js";
import { createRepository } from "../worker/repository.js";

const BASE = "https://bolometro.example";
const NOW = new Date("2026-12-02T10:00:00Z");
const c = (date, extra = {}) => ({ date, time: null, city: "Madrid", venue: "V", ticket_url: "https://t.org", source: "https://s.org", checked_on: "2026-12-01", ...extra });
const bands = [
  { slug: "alfa", name: "Alfa", styles: { primary: "rock" }, updated_on: "2026-12-01", sources: [], concerts: [c("2027-03-10", { sale: { on_sale_at: "2026-12-05T10:00", source: "https://s.org", checked_on: "2026-12-01" } })] },
  { slug: "beta", name: "Beta", styles: { primary: "rock" }, updated_on: "2026-12-01", sources: [], concerts: [c("2027-03-11")] },
];
const repository = createRepository({ bands, styles: [{ slug: "rock", parent: null }] });
const get = (path) => handle(new Request(BASE + path), { ASSETS: { fetch: vi.fn() } }, { now: NOW, repository });

describe("/api/concerts?sale=", () => {
  it("no usa cache diaria ni stale-while-revalidate", async () => {
    const cc = (await get("/api/concerts?sale=soon")).headers.get("cache-control");
    expect(cc).toContain("s-maxage=60");
    expect(cc).not.toContain("stale-while-revalidate");
  });

  it("filtra por seccion de venta", async () => {
    const res = await get("/api/concerts?sale=soon");
    expect(res.status).toBe(200);
    const { concerts } = await res.json();
    expect(concerts.map((x) => x.band.slug)).toEqual(["alfa"]);
  });
  it("valor sin conciertos da lista vacia", async () => {
    expect((await (await get("/api/concerts?sale=limited")).json()).concerts).toEqual([]);
  });
  it("valor invalido -> 400", async () => {
    const res = await get("/api/concerts?sale=nope");
    expect(res.status).toBe(400);
    expect(res.headers.get("cache-control") ?? "").not.toMatch(/s-maxage/);
  });
});
