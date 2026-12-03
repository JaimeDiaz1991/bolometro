// Worker entry point: /api/* is handled here; everything else is served by env.ASSETS (dist/, Vite output).
import defaultData from "../data/concerts-itaca-band.json";
import { cacheKey, cacheTtl, concertsResponse, etagMatches, sha256Hex, todayInMadrid } from "./concerts.js";

// Every JSON response carries nosniff so the browser does not reinterpret the content
const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "x-content-type-options": "nosniff",
};

function json(body, status, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...headers } });
}

/** Response headers: s-maxage reaches at most Madrid midnight; max-age = min(300, s-maxage). */
function cacheHeaders(now, etag) {
  const { sMaxAge, maxAge } = cacheTtl(now);
  return {
    ...JSON_HEADERS,
    "cache-control": `public, max-age=${maxAge}, s-maxage=${sMaxAge}, stale-while-revalidate=300`,
    etag,
  };
}

/** GET/HEAD /api/concerts with Cache API (key = data hash + today), ETag and 304. */
async function cachedResponse(request, { now, data, cache, ctx }) {
  const today = todayInMadrid(now);
  const key = cache ? await cacheKey(data, today) : null;

  let body;
  let etag;
  // A failing cache or an invalid copy (no etag) is treated as a miss
  try {
    const copy = key ? await cache.match(key) : undefined;
    const copyEtag = copy?.headers.get("etag");
    if (copy && copyEtag) {
      body = await copy.text();
      etag = copyEtag;
    }
  } catch {
    body = undefined;
  }

  if (body === undefined) {
    body = JSON.stringify(concertsResponse(data, today));
    etag = `"${await sha256Hex(body)}"`;
    if (key) {
      const newCopy = new Response(body, {
        status: 200,
        headers: { ...JSON_HEADERS, "cache-control": `public, s-maxage=${cacheTtl(now).sMaxAge}`, etag },
      });
      // A failure while saving must never break the response (put may throw synchronously or reject)
      const saved = Promise.resolve().then(() => cache.put(key, newCopy)).catch(() => {});
      if (ctx?.waitUntil) ctx.waitUntil(saved);
      else await saved;
    }
  }

  const headers = cacheHeaders(now, etag);
  if (etagMatches(request.headers.get("if-none-match"), etag)) {
    return new Response(null, {
      status: 304,
      headers: { "cache-control": headers["cache-control"], etag, "x-content-type-options": "nosniff" },
    });
  }
  return new Response(request.method === "HEAD" ? null : body, { status: 200, headers });
}

/**
 * Handles a request. `options` lets tests inject the time, the data and the cache.
 */
export async function handle(request, env, {
  now = new Date(), data = defaultData, cache = globalThis.caches?.default, ctx,
} = {}) {
  const { pathname } = new URL(request.url);

  if (pathname === "/api/concerts") {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return json({ error: "Method not allowed" }, 405, { allow: "GET, HEAD" });
    }
    return cachedResponse(request, { now, data, cache, ctx });
  }

  if (pathname.startsWith("/api/")) {
    return json({ error: "Not found" }, 404);
  }

  return env.ASSETS.fetch(request);
}

export default {
  fetch(request, env, ctx) {
    return handle(request, env, { ctx });
  },
};
