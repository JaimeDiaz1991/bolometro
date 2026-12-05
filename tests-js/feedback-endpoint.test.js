import { describe, expect, it, vi } from "vitest";
import { handle } from "../worker/index.js";

const ASSETS = { fetch: async () => new Response("<html><head><title>x</title></head><body></body></html>", { headers: { "content-type": "text/html" } }) };
const body = { type: "suggest_band", name: "Grupo", url: "https://example.com", token: "t" };
const post = (b, env = {}, opts = {}, headers = {}) =>
  handle(new Request("https://example.test/api/feedback", { method: "POST", headers, body: typeof b === "string" ? b : JSON.stringify(b) }), { ASSETS, ...env }, opts);
const okFetch = () => vi.fn(async () => Response.json({ success: true }));

describe("POST /api/feedback", () => {
  it("204 correcto, sin cache ni cookies", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const res = await post(body, { TURNSTILE_SECRET: "s", FEEDBACK_WEBHOOK_URL: "https://hook.test/x" }, { fetchFn: okFetch() });
    expect(res.status).toBe(204);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("set-cookie")).toBeNull();
    log.mockRestore();
  });
  it("400 invalid, 403 Turnstile, 413 large, 503 without secret, 405 on GET", async () => {
    expect((await post({ ...body, name: "" }, { TURNSTILE_SECRET: "s" }, { fetchFn: okFetch() })).status).toBe(400);
    expect((await post("{", {}, {})).status).toBe(400);
    expect((await post(body, { TURNSTILE_SECRET: "s" }, { fetchFn: async () => Response.json({ success: false }) })).status).toBe(403);
    expect((await post("x".repeat(3000))).status).toBe(413);
    expect((await post(body)).status).toBe(503);
    expect((await post(body, { TURNSTILE_SECRET: "s" }, {}, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    const get = await handle(new Request("https://example.test/api/feedback"), { ASSETS });
    expect(get.status).toBe(405);
  });
  it("503 sin webhook configurado (no se pierde el aviso)", async () => {
    expect((await post(body, { TURNSTILE_SECRET: "s" }, { fetchFn: okFetch() })).status).toBe(503);
  });
  it("honeypot relleno: 204 falso sin entregar", async () => {
    const fetchFn = vi.fn();
    const res = await post({ ...body, website_hp: "bot" }, { TURNSTILE_SECRET: "s", FEEDBACK_WEBHOOK_URL: "https://hook.test/x" }, { fetchFn });
    expect(res.status).toBe(204);
    expect(fetchFn).not.toHaveBeenCalled();
  });
  it("wrangler.jsonc no define TURNSTILE_MODE=off", async () => {
    const { readFileSync } = await import("node:fs");
    expect(readFileSync("wrangler.jsonc", "utf8")).not.toMatch(/TURNSTILE_MODE/);
  });
  it("502 si falla el webhook", async () => {
    const fetchFn = vi.fn(async (url) => (String(url).includes("cloudflare") ? Response.json({ success: true }) : new Response(null, { status: 500 })));
    expect((await post(body, { TURNSTILE_SECRET: "s", FEEDBACK_WEBHOOK_URL: "https://hook.test/x" }, { fetchFn })).status).toBe(502);
  });
  it("/sugerir es noindex y la CSP admite Turnstile", async () => {
    const res = await handle(new Request("https://example.test/sugerir"), { ASSETS });
    expect(await res.text()).toContain("noindex");
    expect(res.headers.get("content-security-policy-report-only")).toContain("frame-src https://challenges.cloudflare.com");
  });
});
