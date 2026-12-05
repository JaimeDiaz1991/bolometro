import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { handle } from "../worker/index.js";
import { SPECULATION_RULES } from "../worker/speculation-rules.js";

const env = { ASSETS: { fetch: async () => new Response("<html><head><title>x</title></head><body></body></html>", { headers: { "content-type": "text/html" } }) } };
const get = (p, headers) => handle(new Request(`https://e.test${p}`, { headers }), env);

describe("reglas", () => {
  const rule = SPECULATION_RULES.prerender[0];
  const text = JSON.stringify(rule);
  it("forma", () => {
    expect(rule.eagerness).toBe("conservative");
    for (const p of ["/bands/*", "/conciertos/*", "/en/bands/*", "/en/conciertos/*"]) expect(text).toContain(p);
    expect(text).toContain('{"not":{"href_matches":"/api/*"}}');
    expect(text).not.toMatch(/https?:/);
  });
});

describe("Worker", () => {
  it("sirve /speculationrules.json", async () => {
    const res = await get("/speculationrules.json");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/speculationrules+json");
    expect(res.headers.get("cache-control")).toMatch(/max-age/);
    expect(await res.json()).toEqual(SPECULATION_RULES);
    const etag = res.headers.get("etag");
    expect(etag).toBeTruthy();
    expect((await get("/speculationrules.json", { "if-none-match": etag })).status).toBe(304);
  });

  it("HEAD no lleva cuerpo y 304 conserva las cabeceras", async () => {
    const head = await handle(new Request("https://e.test/speculationrules.json", { method: "HEAD" }), env);
    expect(head.status).toBe(200);
    expect(await head.text()).toBe("");
    const etag = head.headers.get("etag");
    const res = await get("/speculationrules.json", { "if-none-match": etag });
    expect(res.status).toBe(304);
    expect(res.headers.get("etag")).toBe(etag);
  });

  it("las paginas HTML llevan la cabecera", async () => {
    for (const p of ["/", "/bands/x", "/conciertos/x", "/en/", "/favorites"]) {
      expect((await get(p)).headers.get("speculation-rules"), p).toBe('"/speculationrules.json"');
    }
  });

  it("la API no la lleva", async () => {
    expect((await get("/api/styles")).headers.get("speculation-rules")).toBeNull();
  });

  it("sin script speculationrules inline", () => {
    expect(readFileSync("web/index.html", "utf8")).not.toContain("speculationrules");
    if (existsSync("dist/index.html")) expect(readFileSync("dist/index.html", "utf8")).not.toContain("speculationrules");
  });
});
