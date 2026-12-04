// Worker: per-page metas injected into the HTML, /sitemap.xml and /robots.txt.
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { handle } from "../worker/index.js";
import { createRepository } from "../worker/repository.js";

const BASE = "https://bolometro.example";
const NOW = new Date("2026-12-02T10:00:00Z");
const index = readFileSync("web/index.html", "utf8");
const repository = createRepository({
  styles: [{ slug: "rock", name: { es: "Rock", en: "Rock" } }, { slug: "punk", name: { es: "Punk" }, parent: "rock" }],
  bands: [
    { slug: "a", name: "Alfa", styles: { primary: "punk" }, updated_on: "2026-12-01", sources: [], concerts: [] },
    { slug: "b", name: `Be "ta" <b>`, styles: { primary: "rock" }, updated_on: "2026-12-02", sources: [], concerts: [] },
  ],
});
const assetFetch = vi.fn(async () => new Response(index, { headers: { "content-type": "text/html; charset=utf-8", "content-length": String(index.length), etag: '"asset"' } }));
const get = (path, init = {}) => handle(new Request(BASE + path, init), { ASSETS: { fetch: assetFetch } }, { now: NOW, repository });
const canonical = (h) => h.match(/<link rel="canonical" href="([^"]*)"/)[1];
const title = (h) => h.match(/<title[^>]*>([^<]*)<\/title>/)[1];

describe("band and style pages", () => {
  it("each band gets its own title, canonical and name", async () => {
    const a = await (await get("/bands/a")).text();
    const b = await (await get("/bands/b")).text();
    expect(title(a)).toContain("Alfa");
    expect(canonical(a)).toMatch(/\/bands\/a$/);
    expect(canonical(b)).toMatch(/\/bands\/b$/);
    expect(title(a)).not.toBe(title(b));
  });

  it("escapes names with quotes and angle brackets", async () => {
    const b = await (await get("/bands/b")).text();
    expect(b).toContain("Be &quot;ta&quot; &lt;b&gt;");
    expect(b).not.toContain("<b>");
  });

  it("style page uses the Spanish style name", async () => {
    const res = await get("/styles/punk");
    expect(res.headers.get("content-type")).toMatch(/text\/html/);
    const h = await res.text();
    expect(title(h)).toContain("Punk");
    expect(canonical(h)).toMatch(/\/styles\/punk$/);
  });

  it("html carries a fresh etag, revalidation and no stale content-length", async () => {
    const res = await get("/bands/a");
    expect(res.headers.get("etag")).toMatch(/^"[0-9a-f]{16}"$/);
    expect(res.headers.get("etag")).not.toBe('"asset"');
    expect(res.headers.get("content-length")).toBeNull();
    expect(res.headers.get("cache-control")).toBe("public, max-age=0, must-revalidate");
    const again = await get("/bands/a", { headers: { "if-none-match": res.headers.get("etag") } });
    expect(again.status).toBe(304);
  });

  it("unknown slug: 404 with home metas and noindex (the front paints the page; no soft 404)", async () => {
    for (const path of ["/bands/nope", "/styles/nope", "/bands/%E0%A4%A"]) {
      const res = await get(path);
      expect(res.status).toBe(404);
      const h = await res.text();
      expect(h).toContain('name="robots" content="noindex"');
      expect(title(h)).not.toContain("nope");
    }
  });

  it("known pages are indexable", async () => {
    expect(await (await get("/bands/a")).text()).not.toContain("noindex");
  });

  it("HEAD has no body", async () => {
    const res = await get("/bands/a", { method: "HEAD" });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("");
  });

  it("home is served untouched", async () => {
    expect(await (await get("/")).text()).toBe(index);
  });
});

describe("/sitemap.xml", () => {
  it("lists bands and styles with ETag and 304", async () => {
    const res = await get("/sitemap.xml");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/^application\/xml/);
    const xml = await res.text();
    for (const p of ["/bands/a", "/bands/b", "/styles/rock", "/styles/punk"]) expect(xml).toContain(`${p}</loc>`);
    const again = await get("/sitemap.xml", { headers: { "if-none-match": res.headers.get("etag") } });
    expect(again.status).toBe(304);
  });

  it("rejects POST with 405", async () => {
    const res = await get("/sitemap.xml", { method: "POST" });
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("GET, HEAD");
  });
});

describe("/robots.txt", () => {
  it("is plain text with the Sitemap line", async () => {
    const res = await get("/robots.txt");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/^text\/plain/);
    expect(await res.text()).toMatch(/^Sitemap: https:\/\/.+\/sitemap\.xml$/m);
  });
});

describe("accessibility page", () => {
  it.each(["/accesibilidad", "/accesibilidad/"])("%s serves index.html with its title and canonical, indexable", async (path) => {
    const res = await get(path);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(title(html)).toContain("accesibilidad");
    expect(canonical(html)).toMatch(/\/accesibilidad$/);
    expect(html).not.toContain("noindex");
  });

  it("is in the sitemap and wrangler runs the Worker first for it", async () => {
    expect(await (await get("/sitemap.xml")).text()).toMatch(/<loc>https:\/\/[^<]+\/accesibilidad<\/loc>/);
    const wrangler = readFileSync("wrangler.jsonc", "utf8");
    expect(wrangler).toContain('"/accesibilidad"');
    expect(wrangler).toContain('"/accesibilidad/"');
  });
});

describe("favorites page", () => {
  it.each(["/favorites", "/favorites/"])("%s serves index.html with its title, canonical and noindex", async (path) => {
    const res = await get(path);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(title(html)).toContain("favoritos");
    expect(canonical(html)).toMatch(/\/favorites$/);
    expect(html).toContain('<meta name="robots" content="noindex">');
  });

  it("is not in the sitemap and robots.txt does not block it", async () => {
    expect(await (await get("/sitemap.xml")).text()).not.toContain("/favorites");
    expect(await (await get("/robots.txt")).text()).not.toContain("favorites");
  });

  it("wrangler runs the Worker first for /favorites", () => {
    expect(readFileSync("wrangler.jsonc", "utf8")).toContain('"/favorites"');
  });
});

describe("privacy page", () => {
  it.each(["/privacidad", "/privacidad/"])("%s serves index.html with its title and canonical, indexable", async (path) => {
    const res = await get(path);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(title(html)).toContain("Privacidad");
    expect(canonical(html)).toMatch(/\/privacidad$/);
    expect(html).not.toContain("noindex");
  });

  it("is in the sitemap and wrangler runs the Worker first for it", async () => {
    expect(await (await get("/sitemap.xml")).text()).toMatch(/<loc>https:\/\/[^<]+\/privacidad<\/loc>/);
    const wrangler = readFileSync("wrangler.jsonc", "utf8");
    expect(wrangler).toContain('"/privacidad"');
    expect(wrangler).toContain('"/privacidad/"');
  });
});
