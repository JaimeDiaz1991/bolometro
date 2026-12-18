// BOLO-233: fixed "now" for the e2e. Only with `E2E_NOW` (passed by `wrangler dev --var` in playwright.config.js)
// AND a local host: in production the variable would have no effect even if someone set it.
const E2E_NOW_FORMAT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const LOCAL_HOSTS = ["localhost", "127.0.0.1"];

/** The fixed instant as a Date, or undefined (real time) if the variable or the host do not qualify. */
export function fixedNow(env, url) {
  const value = env?.E2E_NOW;
  if (typeof value !== "string" || !E2E_NOW_FORMAT.test(value)) return undefined;
  let host;
  try {
    host = new URL(url).hostname;
  } catch {
    return undefined;
  }
  if (!LOCAL_HOSTS.includes(host)) return undefined;
  const date = new Date(value);
  // Roundtrip: rejects impossible dates such as 2026-13-40 (Date would roll them over or fail)
  return Number.isNaN(date.getTime()) || date.toISOString().replace(".000", "") !== value ? undefined : date;
}
