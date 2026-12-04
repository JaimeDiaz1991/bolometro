// Worker entry point: /api/* is handled here; everything else is served by env.ASSETS (dist/, Vite output).
//
// API (GET/HEAD, JSON):
//   /api/concerts?band=&style=&city=&from=&to=  upcoming concerts of all bands (each with band:{slug,name}).
//        style includes its descendants; city is an exact match ignoring case/accents; from is never before
//        today (Madrid); to is inclusive; invalid dates => 400. artist/sources only when it is about one band.
//        bandIds=a,b (slugs, max 100): only those bands; empty => []; adds notFound:[unknown slugs]; combined with band = intersection.
//   /api/bands          list of bands {slug,name,styles}
//   /api/bands?ids=a,b  those bands in order, {bands:[{slug,name,styles,nextConcert|null}], notFound}; empty => bands: []
//        Invalid or too many ids => 400. Full contract: docs/openapi.yaml
//   /api/bands/:slug    one band with its upcoming concerts and related bands
//   /api/bands/:slug/related  top 5 related bands {slug,name,styles,score,reasons}; 404 if unknown.
//        score = 3 same primary style + 2 per primary found in the other's secondary + 1 per shared
//        secondary + 1 if both play the same city within 90 days (future concerts); ties: shared styles, name, slug
//   /api/styles         list of styles
// Pages: /bands/:slug and /styles/:slug come with their own title/description/canonical/og:* injected into index.html
//        (unknown slug: 200 + noindex, the front paints the 404); /sitemap.xml and /robots.txt are generated here.
//        /favorites: the same index.html with its own title and noindex (the list lives in the browser); not in the sitemap.
// Every 200 carries a strong ETag (SHA-256 of the body) and answers 304 to If-None-Match;
// Cache-Control: max-age for the browser, s-maxage for the edge, stale-while-revalidate. Errors are never cached.
import { defaultRepository } from "./repository.js";
import { buildRobots, buildSitemap, pageMeta, renderHead } from "./seo.js";
import { filterConcerts, isHttps, isValidDate, parseIds, sanitizeConcert, todayInMadrid } from "./concerts.js";

// Every JSON response carries nosniff so the browser does not reinterpret the content
const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "x-content-type-options": "nosniff",
};

function json(body, status, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...headers } });
}

const notFound = () => json({ error: "Not found" }, 404);

// Browser 1 min, edge 10 min (the body changes at Madrid midnight), serve stale for a day while revalidating
export const CACHE_CONTROL = "public, max-age=60, s-maxage=600, stale-while-revalidate=86400";

// Strong ETag: first 16 hex chars of SHA-256 of the JSON text
export async function etagOf(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  const hex = [...new Uint8Array(digest).slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `"${hex}"`;
}

// If-None-Match check: list, "*" and weak prefix W/ (weak comparison, RFC 9110)
export function matchesEtag(header, etag) {
  if (!header) return false;
  return header.split(",").map((t) => t.trim().replace(/^W\//, "")).some((t) => t === "*" || t === etag);
}

// 200 (or 304) response with ETag and cache headers; no body for HEAD
async function ok(request, body) {
  const text = JSON.stringify(body);
  const etag = await etagOf(text);
  const headers = { ...JSON_HEADERS, etag, "cache-control": CACHE_CONTROL };
  if (matchesEtag(request.headers.get("if-none-match"), etag)) return new Response(null, { status: 304, headers });
  return new Response(request.method === "HEAD" ? null : text, { status: 200, headers });
}

async function concerts(request, url, repository, today) {
  const q = url.searchParams;
  const from = q.get("from");
  const to = q.get("to");
  if ((from !== null && !isValidDate(from)) || (to !== null && !isValidDate(to))) {
    return json({ error: "Invalid date" }, 400);
  }
  const band = q.get("band") || undefined;
  const { ids, error } = parseIds(q.get("bandIds"));
  if (error) return json({ error }, 400);
  // bandIds present: only those bands (empty list => nothing, not everything)
  const resolved = ids ? await repository.getBands(ids) : null;
  const list = await repository.listConcerts({
    from: from && from > today ? from : today,
    band,
    bandIds: resolved ? resolved.found.map((b) => b.slug) : undefined,
    style: q.get("style") || undefined,
  });
  const result = filterConcerts(list, { city: q.get("city"), to }).map(sanitizeConcert);

  // artist/sources only when the answer is about a single band (keeps the front working)
  const bands = await repository.listBands();
  const slug = band ?? (resolved ? (resolved.found.length === 1 ? resolved.found[0].slug : null) : bands.length === 1 ? bands[0].slug : null);
  const data = slug ? await repository.getBand(slug) : null;
  return ok(request, {
    ...(resolved && { notFound: resolved.notFound }),
    artist: data?.name ?? null,
    updated_on: data?.updated_on ?? null,
    today,
    sources: (data?.sources ?? []).filter(isHttps),
    concerts: result,
  });
}

// GET /api/bands?ids=: the requested bands (in order) with their next concert, plus the unknown ids
async function bandsByIds(request, ids, repository, today) {
  const { found, notFound } = await repository.getBands(ids);
  const bands = await Promise.all(found.map(async (b) => {
    const [next] = await repository.listConcerts({ from: today, band: b.slug });
    const c = next && sanitizeConcert(next);
    return {
      slug: b.slug,
      name: b.name,
      styles: b.styles,
      nextConcert: c ? { date: c.date, time: c.time, city: c.city, venue: c.venue, price: c.price, ticket_url: c.ticket_url } : null,
    };
  }));
  return ok(request, { bands, notFound });
}

async function bandDetail(request, slug, repository, today) {
  const band = await repository.getBand(slug);
  if (!band) return notFound();
  const upcomingList = await repository.listConcerts({ from: today, band: slug });
  return ok(request, {
    slug: band.slug,
    name: band.name,
    styles: band.styles,
    updated_on: band.updated_on ?? null,
    sources: (band.sources ?? []).filter(isHttps),
    concerts: upcomingList.map(sanitizeConcert),
    related: (await repository.related(slug, { today })).map(({ slug, name, styles }) => ({ slug, name, styles })),
  });
}

// sitemap.xml and robots.txt: generated from the repository, with ETag like the API
async function textFile(request, pathname, repository) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD" } });
  }
  const isMap = pathname === "/sitemap.xml";
  const text = isMap
    ? buildSitemap({ bands: await repository.listBands().then((l) => Promise.all(l.map((b) => repository.getBand(b.slug)))), styles: await repository.listStyles() })
    : buildRobots();
  const etag = await etagOf(text);
  const headers = {
    "content-type": isMap ? "application/xml; charset=utf-8" : "text/plain; charset=utf-8",
    "x-content-type-options": "nosniff",
    etag,
    "cache-control": CACHE_CONTROL,
  };
  if (matchesEtag(request.headers.get("if-none-match"), etag)) return new Response(null, { status: 304, headers });
  return new Response(request.method === "HEAD" ? null : text, { status: 200, headers });
}

// index.html with the metas of one band/style; unknown or malformed slug => generic metas + noindex
async function withMeta(request, asset, kind, rawSlug, repository) {
  let slug = null;
  try {
    slug = decodeURIComponent(rawSlug);
  } catch {
    // malformed: treated as unknown
  }
  let meta = { noindex: true };
  if (slug !== null && kind === "bands") {
    const band = await repository.getBand(slug);
    if (band) meta = pageMeta({ route: "band", name: band.name, slug });
  } else if (slug !== null) {
    const style = (await repository.listStyles()).find((s) => s.slug === slug);
    if (style) meta = pageMeta({ route: "style", name: style.name?.es ?? style.slug, slug });
  }
  return withHtml(request, asset, meta);
}

// index.html with the given metas, ETag and revalidation headers
async function withHtml(request, asset, meta) {
  const html = renderHead(await asset.text(), meta);
  const etag = await etagOf(html);
  const headers = new Headers(asset.headers);
  headers.delete("content-length");
  headers.set("etag", etag);
  headers.set("cache-control", "public, max-age=0, must-revalidate");
  if (matchesEtag(request.headers.get("if-none-match"), etag)) return new Response(null, { status: 304, headers });
  return new Response(request.method === "HEAD" ? null : html, { status: 200, headers });
}

/**
 * Handles a request. `options` lets tests inject the time and the repository.
 */
export async function handle(request, env, { now = new Date(), repository = defaultRepository } = {}) {
  const url = new URL(request.url);
  const { pathname } = url;

  if (pathname === "/sitemap.xml" || pathname === "/robots.txt") return textFile(request, pathname, repository);

  if (!pathname.startsWith("/api/")) {
    // Front routes (/, /bands/x, /styles/x): the SPA's index.html (asked as "/": ASSETS redirects "/index.html" to "/" with a 307); the front paints 404s for unknown slugs
    const page = pathname.match(/^\/(bands|styles)\/([^/.]+)\/?$/);
    const favorites = /^\/favorites\/?$/.test(pathname);
    const spa = page || favorites || pathname === "/";
    if (spa && (request.method === "GET" || request.method === "HEAD")) {
      const res = await env.ASSETS.fetch(new Request(new URL("/", url), request));
      if (favorites && res.status === 200) return withHtml(request, res, pageMeta({ route: "favorites" }));
      return page && res.status === 200 ? withMeta(request, res, page[1], page[2], repository) : res;
    }
    return env.ASSETS.fetch(request);
  }

  const bandMatch = pathname.match(/^\/api\/bands\/([^/]+)$/);
  const relatedMatch = pathname.match(/^\/api\/bands\/([^/]+)\/related$/);
  const known = ["/api/concerts", "/api/bands", "/api/styles"].includes(pathname) || bandMatch || relatedMatch;
  if (!known) return notFound();

  if (request.method !== "GET" && request.method !== "HEAD") {
    return json({ error: "Method not allowed" }, 405, { allow: "GET, HEAD" });
  }

  const today = todayInMadrid(now);
  if (pathname === "/api/concerts") return concerts(request, url, repository, today);
  if (pathname === "/api/bands") {
    const { ids, error } = parseIds(url.searchParams.get("ids"));
    if (error) return json({ error }, 400);
    return ids ? bandsByIds(request, ids, repository, today) : await ok(request, { bands: await repository.listBands() });
  }
  if (pathname === "/api/styles") return await ok(request, { styles: await repository.listStyles() });

  let slug;
  try {
    slug = decodeURIComponent((relatedMatch ?? bandMatch)[1]);
  } catch {
    return notFound();
  }
  if (relatedMatch) {
    const related = await repository.related(slug, { today });
    return related ? await ok(request, { slug, related }) : notFound();
  }
  return bandDetail(request, slug, repository, today);
}

export default {
  fetch(request, env) {
    return handle(request, env);
  },
};
