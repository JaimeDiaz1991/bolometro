// Security headers are on EVERY Worker response (BOLO-98)
import { describe, expect, it, vi } from "vitest";
import { handle } from "../worker/index.js";

const BASE = "https://example.test";
const HTML = '<html><head><title>x</title></head><body><script type="module" src="/a.js"></script></body></html>';
const assets = {
  fetch: vi.fn(async (req) => {
    const p = new URL(req.url).pathname;
    if (p === "/assets/a.css") return new Response("body{}", { headers: { "content-type": "text/css", "cache-control": "max-age=31536000" } });
    if (p === "/og-image.png") return new Response("png", { headers: { "content-type": "image/png" } });
    if (p === "/" ) return new Response(HTML, { headers: { "content-type": "text/html" } });
    return new Response(HTML, { status: 404, headers: { "content-type": "text/html" } });
  }),
};
const get = (path, init = {}, env = {}) => handle(new Request(BASE + path, init), { ASSETS: assets, ...env });

const paths = ["/api/concerts", "/api/bands", "/api/styles", "/api/nada", "/sitemap.xml", "/robots.txt", "/speculationrules.json", "/", "/en", "/bands/x", "/conciertos/x", "/favorites", "/assets/a.css", "/og-image.png", "/ruta-desconocida", "/en/otra"];

describe("security headers on every response", () => {
  for (const p of paths) {
    it(p, async () => {
      const res = await get(p);
      expect(res.headers.get("content-security-policy-report-only")).toContain("default-src 'none'");
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
      expect(res.headers.get("strict-transport-security")).toBeTruthy();
      expect(res.headers.get("referrer-policy")).toBeTruthy();
    });
  }
  it("enforce via env.CSP_MODE", async () => {
    const res = await get("/api/bands", {}, { CSP_MODE: "enforce" });
    expect(res.headers.get("content-security-policy")).toContain("default-src 'none'");
    expect(res.headers.get("content-security-policy-report-only")).toBeNull();
  });
  it("304 with headers and etag/cache-control intact", async () => {
    const first = await get("/api/bands");
    const etag = first.headers.get("etag");
    const res = await get("/api/bands", { headers: { "if-none-match": etag } });
    expect(res.status).toBe(304);
    expect(res.headers.get("etag")).toBe(etag);
    expect(res.headers.get("x-frame-options")).toBe("DENY");
    expect(res.headers.get("cache-control")).toBe(first.headers.get("cache-control"));
  });
  it("assets: content-type and cache-control intact; 404 keeps its status", async () => {
    const css = await get("/assets/a.css");
    expect(css.headers.get("content-type")).toBe("text/css");
    expect(css.headers.get("cache-control")).toBe("max-age=31536000");
    expect((await get("/ruta-desconocida")).status).toBe(404);
  });
  it("the HTML keeps the front script", async () => {
    const html = await (await get("/")).text();
    expect(html).toContain('src="/a.js"');
  });
});
