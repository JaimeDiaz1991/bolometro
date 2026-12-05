// Safe external URLs (BOLO-98): shared by the Worker and the front.
// Only absolute https URLs, no credentials, no control chars or spaces, bounded length.
export const MAX_URL_LENGTH = 2048;

/** true if `url` is a string with a safe absolute https URL. */
export function isSafeHttpsUrl(url) {
  if (typeof url !== "string" || url.length > MAX_URL_LENGTH || !url.startsWith("https://")) return false;
  if (!/^https:\/\/[^/?#]/.test(url)) return false; // URL would normalise "https:///x" to host x
  for (const ch of url) {
    const c = ch.charCodeAt(0);
    if (c <= 0x20 || (c >= 0x7f && c <= 0x9f) || ch === "\\") return false; // control chars, spaces, backslash
  }
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname !== "" && u.username === "" && u.password === "";
  } catch {
    return false;
  }
}

/** The URL if it is safe, otherwise null; with `hosts` (array) the hostname must be one of them or a subdomain. */
export function safeHttpsUrl(url, { hosts } = {}) {
  if (!isSafeHttpsUrl(url)) return null;
  if (!hosts) return url;
  const host = new URL(url).hostname.toLowerCase();
  return hosts.some((h) => host === h || host.endsWith(`.${h}`)) ? url : null;
}
