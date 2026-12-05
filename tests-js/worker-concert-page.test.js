// Concert page: /conciertos/:slug (metas + JSON-LD), /api/concerts/:slug and sitemap.
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { handle } from "../worker/index.js";
import { createRepository } from "../worker/repository.js";

const BASE = "https://bolometro.example";
const NOW = new Date("2026-12-04T10:00:00Z");
const index = readFileSync("web/index.html", "utf8");
const repository = createRepository({
  styles: [],
  bands: [{
    slug: "itaca-band", name: "Itaca <Band>", styles: { primary: "rock" }, updated_on: "2026-12-01", sources: [],
    concerts: [
      { date: "2027-02-05", time: "21:00", city: "Burgos", venue: "And\u00e9n 56", ticket_url: "https://t.example/x", source: "https://t.example/x", checked_on: "2026-12-03",
        price: { min: 20, source: "https://t.example/x", checked_on: "2026-12-03" } },
      { date: "2026-01-01", time: null, city: "Pasada", venue: "Sala", ticket_url: null, source: "https://t.example/y", checked_on: "2026-01-02" },
    ],
  }],
});
const assets = { fetch: vi.fn(async () => new Response(index, { headers: { "content-type": "text/html; charset=utf-8", etag: '"a"' } })) };
const get = (path, init = {}) => handle(new Request(BASE + path, init), { ASSETS: assets }, { now: NOW, repository });
const SLUG = "itaca-band-burgos-anden-56-2027-02-05";

describe("/conciertos/:slug", () => {
  it("injects title, canonical and parseable JSON-LD", async () => {
    const html = await (await get(`/conciertos/${SLUG}`)).text();
    expect(html).toMatch(new RegExp(`<link rel="canonical" href="[^"]*/conciertos/${SLUG}"`));
    expect(html).toMatch(/<title[^>]*>[^<]*Itaca &lt;Band&gt; en Burgos/);
    const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    const ld = JSON.parse(m[1]);
    expect(ld["@type"]).toBe("MusicEvent");
    expect(ld.offers).toMatchObject({ price: 20, priceCurrency: "EUR" });
    expect(html).not.toContain('content="noindex"');
  });

  it("past concert: 200 with JSON-LD", async () => {
    const res = await get("/conciertos/itaca-band-pasada-sala-2026-01-01");
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("application/ld+json");
  });

  it("unknown slug: 404 + noindex and no JSON-LD", async () => {
    const res = await get("/conciertos/nada");
    expect(res.status).toBe(404);
    const html = await res.text();
    expect(html).toContain('name="robots" content="noindex"');
    expect(html).not.toContain("application/ld+json");
  });
});

describe("GET /api/concerts/:slug", () => {
  it("200 with the concert and its band; 404 if unknown; 304 with ETag", async () => {
    const res = await get(`/api/concerts/${SLUG}`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ slug: SLUG, city: "Burgos", band: { slug: "itaca-band", name: "Itaca <Band>" } });
    expect((await get("/api/concerts/nada")).status).toBe(404);
    const again = await get(`/api/concerts/${SLUG}`, { headers: { "if-none-match": res.headers.get("etag") } });
    expect(again.status).toBe(304);
  });

  it("/api/concerts exposes each concert slug", async () => {
    const body = await (await get("/api/concerts")).json();
    expect(body.concerts[0].slug).toBe(SLUG);
  });
});

describe("sitemap", () => {
  it("lists future concerts with lastmod = checked_on and skips past ones", async () => {
    const xml = await (await get("/sitemap.xml")).text();
    expect(xml).toMatch(new RegExp(`/conciertos/${SLUG}</loc>\\s*<lastmod>2026-12-03</lastmod>`));
    expect(xml).not.toContain("pasada");
  });
});

describe("configuration", () => {
  it("wrangler runs the Worker first for /conciertos/*", () => {
    expect(readFileSync("wrangler.jsonc", "utf8")).toContain('"run_worker_first": ["/*"]');
  });
});

describe("BOLO-75: status, previous_venue and history in the API", () => {
  const repo = createRepository({
    styles: [],
    bands: [{
      slug: "itaca-band", name: "Itaca", styles: { primary: "rock" }, updated_on: "2026-12-01", sources: [],
      concerts: [{
        date: "2027-02-05", time: "21:00", city: "Burgos", venue: "Sala Nueva", ticket_url: "https://t.example/x", source: "https://t.example/x",
        checked_on: "2026-12-03", status: "venue_changed", previous_venue: "Sala Vieja",
        history: [{ on: "2026-12-03", change: "venue", from: "Sala Vieja", to: "Sala Nueva" }],
      }],
    }],
  });
  const call = (path) => handle(new Request(BASE + path), { ASSETS: assets }, { now: NOW, repository: repo });

  it("/api/concerts exposes the new fields and keeps the tickets link", async () => {
    const body = await (await call("/api/concerts?band=itaca-band")).json();
    expect(body.concerts[0]).toMatchObject({ status: "venue_changed", previous_venue: "Sala Vieja", ticket_url: "https://t.example/x" });
    expect(body.concerts[0].history).toHaveLength(1);
  });

  it("/api/concerts/:slug exposes them too", async () => {
    const body = await (await call("/api/concerts/itaca-band-burgos-sala-nueva-2027-02-05")).json();
    expect(body).toMatchObject({ status: "venue_changed", previous_venue: "Sala Vieja" });
    expect(body.history[0]).toEqual({ on: "2026-12-03", change: "venue", from: "Sala Vieja", to: "Sala Nueva" });
  });
});
