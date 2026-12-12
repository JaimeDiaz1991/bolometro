// Security headers and CSP (BOLO-98). Single source of truth: applied to EVERY Worker response.
// Switch: env.CSP_MODE in wrangler.jsonc ("report-only" by default, "enforce" to apply).
// Details and procedure: docs/seguridad-front.md

export const REPORT_PATH = "/api/csp-report";

// The front has no inline scripts or styles (JSON-LD is a data block, it is not executed)
export function buildCsp() {
  return [
    "default-src 'none'",
    "script-src 'self' https://challenges.cloudflare.com", // widget Turnstile (BOLO-79)
    "style-src 'self'",
    "img-src 'self'",
    "font-src 'self'",
    "connect-src 'self' https://challenges.cloudflare.com",
    "frame-src https://challenges.cloudflare.com",
    "manifest-src 'self'",
    "worker-src 'self'", // service worker (BOLO-179)
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "upgrade-insecure-requests",
    `report-uri ${REPORT_PATH}`,
    "report-to csp",
  ].join("; ");
}

// Anything other than "enforce" is report-only (fail safe: never breaks the site)
export const cspMode = (env) => (env?.CSP_MODE === "enforce" ? "enforce" : "report-only");

const FIXED = {
  "strict-transport-security": "max-age=31536000; includeSubDomains", // no preload: workers.dev is a shared domain
  "referrer-policy": "strict-origin-when-cross-origin",
  // geolocation only for ourselves: the "near me" button (BOLO-74) asks for it after a click
  "permissions-policy": "geolocation=(self), camera=(), microphone=(), payment=(), usb=(), interest-cohort=()",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "cross-origin-opener-policy": "same-origin",
  "reporting-endpoints": `csp="${REPORT_PATH}"`,
};

// Returns a new Response (ASSETS ones have immutable headers) without overriding content-type, etag or cache-control
export function applySecurityHeaders(response, env) {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(FIXED)) headers.set(k, v);
  headers.delete("content-security-policy");
  headers.delete("content-security-policy-report-only");
  headers.set(cspMode(env) === "enforce" ? "content-security-policy" : "content-security-policy-report-only", buildCsp());
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
