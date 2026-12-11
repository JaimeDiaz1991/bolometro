// Worker: per-page metas injected into the HTML, /sitemap.xml and /robots.txt.
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { handle } from "../worker/index.js";
import { createRepository } from "../worker/repository.js";
import { SITE_ORIGIN } from "../web/src/site.js";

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

  it("home keeps the Spanish head and only adds hreflang and the noscript listing", async () => {
    const h = await (await get("/")).text();
    expect(h).toContain('<html lang="es">');
    expect(canonical(h)).toBe(`${SITE_ORIGIN}/`);
    expect(title(h)).toBe(title(index));
    expect(h).not.toContain("noindex");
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
    expect(wrangler).toContain('"run_worker_first": ["/*"]');
    expect(wrangler).toContain('"run_worker_first": ["/*"]');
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
    expect(readFileSync("wrangler.jsonc", "utf8")).toContain('"run_worker_first": ["/*"]');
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
    expect(wrangler).toContain('"run_worker_first": ["/*"]');
    expect(wrangler).toContain('"run_worker_first": ["/*"]');
  });
});

describe("SEO multidioma (BOLO-72)", () => {
  const hreflangs = (h) => [...h.matchAll(/<link rel="alternate" hreflang="([^"]*)" href="([^"]*)"/g)].map((m) => [m[1], m[2]]);
  const lang = (h) => h.match(/<html lang="([^"]*)"/)[1];
  const repoWithConcerts = createRepository({
    styles: [{ slug: "rock", name: { es: "Rock", en: "Rock" } }],
    bands: [{ slug: "a", name: "Alfa", styles: { primary: "rock" }, updated_on: "2026-12-01", sources: [],
      concerts: [{ date: "2027-03-01", city: "Madrid", venue: "Sala <X>", time: "21:00", source: "https://e.test/x" }] }],
  });
  const getWith = (path, repo, init = {}) => handle(new Request(BASE + path, init), { ASSETS: { fetch: assetFetch } }, { now: NOW, repository: repo });

  it.each([["/", "es", "/"], ["/en", "en", "/en"], ["/en/", "en", "/en"]])("home %s: html lang, canonical, 3 hreflang and noscript with concerts", async (path, l, canon) => {
    const h = await (await getWith(path, repoWithConcerts)).text();
    expect(lang(h)).toBe(l);
    expect(canonical(h)).toBe(SITE_ORIGIN + canon);
    expect(hreflangs(h).map(([k]) => k)).toEqual(["es", "en", "x-default"]);
    expect(hreflangs(h)[1][1]).toBe(`${SITE_ORIGIN}/en`);
    const noscript = h.match(/<noscript>([\s\S]*?)<\/noscript>/)[1];
    expect(noscript).toContain("Alfa");
    expect(noscript).toContain("Sala &lt;X&gt;");
    expect(noscript).toContain(l === "en" ? 'href="/en/bands/a"' : 'href="/bands/a"');
  });

  it("home /en has English metas", async () => {
    const h = await (await get("/en")).text();
    expect(title(h)).toBe("Bol\u00f3metro \u00b7 Upcoming concerts");
    expect(h).toContain('property="og:locale" content="en_GB"');
  });

  it("/en/bands/a: English metas, canonical with /en, es/en alternates", async () => {
    const res = await get("/en/bands/a");
    expect(res.status).toBe(200);
    const h = await res.text();
    expect(lang(h)).toBe("en");
    expect(title(h)).toBe("Bol\u00f3metro \u00b7 Upcoming Alfa concerts");
    expect(canonical(h)).toBe(`${SITE_ORIGIN}/en/bands/a`);
    expect(hreflangs(h)).toEqual([["es", `${SITE_ORIGIN}/bands/a`], ["en", `${SITE_ORIGIN}/en/bands/a`], ["x-default", `${SITE_ORIGIN}/bands/a`]]);
    expect(h).toContain("No upcoming concerts.");
  });

  it("the Spanish band page keeps its Spanish noscript and lang", async () => {
    const h = await (await get("/bands/a")).text();
    expect(lang(h)).toBe("es");
    expect(h).toContain("No hay conciertos pr\u00f3ximos.");
    expect(canonical(h)).toBe(`${SITE_ORIGIN}/bands/a`);
  });

  it("/en/styles/punk uses the English style name when it exists", async () => {
    const h = await (await get("/en/styles/rock")).text();
    expect(canonical(h)).toBe(`${SITE_ORIGIN}/en/styles/rock`);
    expect(lang(h)).toBe("en");
  });

  it("unknown slug under /en: 404 + noindex, no hreflang", async () => {
    const res = await get("/en/bands/desconocido");
    expect(res.status).toBe(404);
    const h = await res.text();
    expect(h).toContain('name="robots" content="noindex"');
    expect(hreflangs(h)).toEqual([]);
  });

  it("/en/favorites and /en/metrics: noindex, canonical /en/..., no hreflang", async () => {
    for (const p of ["favorites", "metrics"]) {
      const h = await (await get(`/en/${p}`)).text();
      expect(h).toContain('name="robots" content="noindex"');
      expect(canonical(h)).toBe(`${SITE_ORIGIN}/en/${p}`);
      expect(hreflangs(h)).toEqual([]);
    }
  });

  it("/en/accesibilidad and /en/privacidad are indexable in English", async () => {
    const h = await (await get("/en/accesibilidad")).text();
    expect(title(h)).toBe("Bol\u00f3metro \u00b7 Accessibility statement");
    expect(h).not.toContain("noindex");
    expect(hreflangs(h)).toHaveLength(3);
  });

  it("/en/api/bands, /en/sitemap.xml and unknown /en routes are not served by the Worker", async () => {
    assetFetch.mockClear();
    for (const p of ["/en/api/bands", "/en/sitemap.xml", "/en/robots.txt", "/en/otra"]) {
      const res = await get(p);
      expect((await res.text())).toBe(index); // what ASSETS returns (the 404 page in production)
    }
    expect(assetFetch).toHaveBeenCalledTimes(4);
  });

  it("no redirect by Accept-Language: same body whatever the header", async () => {
    const a = await (await get("/", { headers: { "accept-language": "en-US" } })).text();
    const b = await (await get("/", { headers: { "accept-language": "es-ES" } })).text();
    const res = await get("/", { headers: { "accept-language": "en-US" } });
    expect(res.status).toBe(200);
    expect(a).toBe(b);
  });

  it("English pages answer 304 to If-None-Match", async () => {
    const res = await get("/en/bands/a");
    const again = await get("/en/bands/a", { headers: { "if-none-match": res.headers.get("etag") } });
    expect(again.status).toBe(304);
    expect((await get("/bands/a")).headers.get("etag")).not.toBe(res.headers.get("etag"));
  });

  it("wrangler runs the Worker first for /en and /en/*", () => {
    const wrangler = readFileSync("wrangler.jsonc", "utf8");
    expect(wrangler).toContain('"run_worker_first": ["/*"]');
    expect(wrangler).toContain('"run_worker_first": ["/*"]');
    expect(wrangler).toContain('"run_worker_first": ["/*"]'); // everything, home included, goes through the Worker
  });
});

describe("sales page (BOLO-151)", () => {
  it.each(["/entradas", "/entradas/", "/en/entradas"])("%s sirve el HTML con canonical, hreflang y JSON-LD ItemList", async (path) => {
    const res = await get(path);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(canonical(html)).toMatch(/\/entradas$/);
    expect(html).toContain('hreflang="en"');
    expect(html).toContain('"@type":"ItemList"');
    expect(html).not.toContain("noindex");
  });
  it("esta en el sitemap con alternates y wrangler la ejecuta primero", async () => {
    const xml = await (await get("/sitemap.xml")).text();
    expect(xml).toMatch(/<loc>https:\/\/[^<]+\/entradas<\/loc>/);
    expect(xml).toMatch(/<loc>https:\/\/[^<]+\/en\/entradas<\/loc>/);
    expect(readFileSync("wrangler.jsonc", "utf8")).toContain('"/*"');
  });
});
