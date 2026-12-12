// BOLO-172 spike: server-rendered home with edge cache. Not deployed with the site.
import { concertsCacheControl, storedCacheControl } from "../../worker/cache-control.js";
import { sanitizeConcert, todayInMadrid, upcoming } from "../../worker/concerts.js";
import { defaultRepository } from "../../worker/repository.js";
import { bandsWithStyle } from "../../web/src/filters.js";
import { renderPage } from "./templates.js";

const PATHS = { "/": "es", "/en": "en" };
const HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "content-security-policy": "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
};

async function page(repository, lang, today) {
  const [all, bands, styles] = await Promise.all([repository.listConcerts(), repository.listBands(), repository.listStyles()]);
  const stylesOf = new Map(bands.map((b) => [b.slug, styles.filter((s) => bandsWithStyle([b], styles, s.slug).length).map((s) => s.slug)]));
  const concerts = upcoming(all, today).map((c) => ({ ...sanitizeConcert(c), band: c.band, styles: stylesOf.get(c.band.slug) ?? [] }));
  const cities = [...new Set(concerts.map((c) => c.area ?? c.city))].sort((a, b) => a.localeCompare(b, "es"));
  return renderPage({ concerts, cities, styles, lang, today });
}

async function etagOf(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return `"${[...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("")}"`;
}

export function createHandler({ repository = defaultRepository, cache = () => globalThis.caches?.default, now = () => new Date() } = {}) {
  return async function fetch(request, env = {}) {
    const url = new URL(request.url);
    const lang = Object.hasOwn(PATHS, url.pathname) ? PATHS[url.pathname] : null;
    if (!lang) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
    if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } });
    try {
      const date = now();
      const today = todayInMadrid(date);
      // ?nocache=1 skips the cache (to measure the miss); spike only
      const store = url.searchParams.has("nocache") ? null : cache();
      let key = null;
      let text = null;
      let etag = null;
      let state = store ? "MISS" : "BYPASS";
      if (store) {
        const params = new URLSearchParams({ v: await repository.dataVersion(), d: today, dep: env.CF_VERSION_METADATA?.id ?? "" });
        key = `https://ssr-spike.invalid/${lang}?${params}`;
        const hit = await store.match(new Request(key)).catch(() => null);
        if (hit?.headers.get("etag")) {
          [text, etag, state] = [await hit.text(), hit.headers.get("etag"), "HIT"];
        }
      }
      if (text === null) {
        text = await page(repository, lang, today);
        etag = await etagOf(text);
        if (key) await store.put(new Request(key), new Response(text, { headers: { ...HEADERS, etag, "cache-control": storedCacheControl(date) } })).catch(() => {});
      }
      const headers = { ...HEADERS, etag, "cache-control": concertsCacheControl(date), "x-ssr-cache": state };
      const seen = (request.headers.get("if-none-match") ?? "").split(",").map((v) => v.trim().replace(/^W\//, ""));
      if (seen.includes(etag)) return new Response(null, { status: 304, headers });
      return new Response(request.method === "HEAD" ? null : text, { headers });
    } catch (error) {
      console.error("ssr", error?.message);
      return new Response("Error", { status: 500, headers: { "cache-control": "no-store" } });
    }
  };
}

export default { fetch: createHandler() };
