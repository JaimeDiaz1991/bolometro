// Security headers and CSP (BOLO-98): pure module
import { describe, expect, it } from "vitest";
import { applySecurityHeaders, buildCsp, cspMode } from "../worker/security-headers.js";

describe("buildCsp", () => {
  const csp = buildCsp();
  it("has the mandatory directives", () => {
    for (const d of ["default-src 'none'", "script-src 'self'", "style-src 'self'", "object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "connect-src 'self'", "report-uri /api/csp-report"]) {
      expect(csp).toContain(d);
    }
  });
  it("does not loosen the policy", () => {
    expect(csp).not.toMatch(/unsafe-inline|unsafe-eval|\*/);
  });
});

describe("cspMode", () => {
  it("report-only by default and for unknown values", () => {
    expect(cspMode(undefined)).toBe("report-only");
    expect(cspMode({})).toBe("report-only");
    expect(cspMode({ CSP_MODE: "loquesea" })).toBe("report-only");
    expect(cspMode({ CSP_MODE: "enforce" })).toBe("enforce");
  });
});

describe("applySecurityHeaders", () => {
  it("report-only uses the -Report-Only header", () => {
    const h = applySecurityHeaders(new Response("x"), {}).headers;
    expect(h.get("content-security-policy-report-only")).toContain("script-src 'self'");
    expect(h.get("content-security-policy")).toBeNull();
  });
  it("allows only our own service worker", () => {
    expect(applySecurityHeaders(new Response("x"), {}).headers.get("content-security-policy-report-only")).toContain("worker-src 'self'");
  });
  it("enforce uses the normal header", () => {
    const h = applySecurityHeaders(new Response("x"), { CSP_MODE: "enforce" }).headers;
    expect(h.get("content-security-policy")).toContain("script-src 'self'");
    expect(h.get("content-security-policy-report-only")).toBeNull();
  });
  it("fixed headers", () => {
    const h = applySecurityHeaders(new Response("x"), {}).headers;
    expect(h.get("strict-transport-security")).toBe("max-age=31536000; includeSubDomains");
    expect(h.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    expect(h.get("permissions-policy")).toContain("geolocation=(self)");
    expect(h.get("x-content-type-options")).toBe("nosniff");
    expect(h.get("x-frame-options")).toBe("DENY");
    expect(h.get("cross-origin-opener-policy")).toBe("same-origin");
    expect(h.get("reporting-endpoints")).toBe('csp="/api/csp-report"');
  });
  it("keeps status, body and headers, with immutable headers and 304", async () => {
    const immutable = new Response("hello", { status: 404, headers: { "content-type": "text/css", etag: '"a"', "cache-control": "max-age=5" } });
    const res = applySecurityHeaders(immutable, {});
    expect(res.status).toBe(404);
    expect(await res.text()).toBe("hello");
    expect(res.headers.get("content-type")).toBe("text/css");
    expect(res.headers.get("etag")).toBe('"a"');
    expect(res.headers.get("cache-control")).toBe("max-age=5");
    const r304 = applySecurityHeaders(new Response(null, { status: 304 }), {});
    expect(r304.status).toBe(304);
    expect(r304.headers.get("x-frame-options")).toBe("DENY");
  });
});
