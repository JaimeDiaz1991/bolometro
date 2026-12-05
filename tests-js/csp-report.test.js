// POST /api/csp-report (BOLO-98)
import { afterEach, describe, expect, it, vi } from "vitest";
import { handle } from "../worker/index.js";
import { normalizeReport } from "../worker/csp-report.js";

const BASE = "https://example.test";
const env = { ASSETS: { fetch: vi.fn() } };
const post = (body, headers = {}) =>
  handle(new Request(BASE + "/api/csp-report", { method: "POST", body, headers: { "content-type": "application/csp-report", ...headers } }), env);

const legacy = JSON.stringify({
  "csp-report": {
    "document-uri": "https://example.test/favorites?x=1#frag",
    referrer: "https://secret.test/",
    "violated-directive": "script-src-elem",
    "effective-directive": "script-src-elem",
    "blocked-uri": "https://evil.test/a.js?token=1",
    "script-sample": "alert(1)",
    "original-policy": "default-src 'none'",
    disposition: "report",
    "status-code": 200,
  },
});

afterEach(() => vi.restoreAllMocks());

describe("normalizeReport", () => {
  it("reduces to the minimum: no query, hash, referrer or sample", () => {
    const [r] = normalizeReport(JSON.parse(legacy));
    expect(r).toEqual({
      documentPath: "/favorites",
      directive: "script-src-elem",
      blocked: "https://evil.test",
      disposition: "report",
      statusCode: 200,
    });
  });
  it("accepts the reports+json format and special schemes", () => {
    const rs = normalizeReport([{ type: "csp-violation", body: { documentURL: "https://example.test/bands/x?y", effectiveDirective: "style-src-attr", blockedURL: "inline", disposition: "enforce", sourceFile: "https://example.test/assets/a.js?q#h" } }]);
    expect(rs[0]).toMatchObject({ documentPath: "/bands/x", directive: "style-src-attr", blocked: "inline", sourceFile: "https://example.test/assets/a.js" });
  });
});

describe("POST /api/csp-report", () => {
  it("204 with no cookies and no cache (both formats) and logs no personal data", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const a = await post(legacy);
    expect(a.status).toBe(204);
    expect(a.headers.get("cache-control")).toBe("no-store");
    expect(a.headers.get("set-cookie")).toBeNull();
    const b = await post(JSON.stringify([{ type: "csp-violation", body: { documentURL: "https://example.test/", effectiveDirective: "img-src", blockedURL: "data" } }]), { "content-type": "application/reports+json" });
    expect(b.status).toBe(204);
    const out = log.mock.calls.map((c) => c.join(" ")).join("\n");
    expect(out).toContain("csp-violation");
    for (const leak of ["token=1", "frag", "secret", "alert(1)", "x=1", "original-policy"]) expect(out).not.toContain(leak);
  });
  it("413 by content-length and by real size", async () => {
    expect((await post("{}", { "content-length": "999999" })).status).toBe(413);
    expect((await post(JSON.stringify({ a: "x".repeat(9000) }))).status).toBe(413);
  });
  it("400 on invalid JSON", async () => {
    expect((await post("{no")).status).toBe(400);
  });
  it("405 on GET and 403 cross-site", async () => {
    const g = await handle(new Request(BASE + "/api/csp-report"), env);
    expect(g.status).toBe(405);
    expect(g.headers.get("allow")).toBe("POST");
    expect((await post(legacy, { "sec-fetch-site": "cross-site" })).status).toBe(403);
  });
});
