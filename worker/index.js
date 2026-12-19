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
//   /api/concerts/:slug one concert (any date) with band:{slug,name}; 404 if unknown (BOLO-89)
//   /api/styles         list of styles
//   /ical/bands/:slug.ics, /ical/favorites.ics?g=a,b and /ical/entradas.ics?city=&g=: iCalendar feeds (BOLO-77, 186), text/calendar, ETag/304, not indexed.
// Pages: /bands/:slug and /styles/:slug come with their own title/description/canonical/og:* injected into index.html
//        (unknown slug or route: 404 + noindex with the text of the URL's language, BOLO-56/174); /sitemap.xml and /robots.txt are generated here.
//        POST /api/events (anonymous favorites events, 204/400/413) and GET /api/metrics (aggregated counters); /metrics is the panel page (noindex).
//        POST /api/vitals (anonymous Core Web Vitals, 204/400/403/413/415/429/503) and GET /api/vitals (p75 per day x route x device, BOLO-97).
//        /conciertos/:slug: concert page with title/canonical/og:* and JSON-LD MusicEvent (unknown: 404 + noindex); future ones go in the sitemap (lastmod = checked_on).
//        /en and /en/...: English version of every front route (own canonical, hreflang es/en/x-default, metas in English, BOLO-72); / and /en carry a <noscript> with the upcoming concerts. No redirects by Accept-Language.
//        /favorites: the same index.html with its own title, noindex and a shell without user data (the list lives in the browser); not in the sitemap.
// Every response (assets, 304, errors) goes through applySecurityHeaders: CSP (report-only unless env.CSP_MODE = "enforce") and
//        security headers (worker/security-headers.js, BOLO-98). POST /api/csp-report receives the violation reports (204/400/403/405/413).
// Every 200 carries a strong ETag (SHA-256 of the body) and answers 304 to If-None-Match;
// Cache-Control: max-age for the browser, s-maxage for the edge, stale-while-revalidate. Errors are never cached.
// /api/concerts (BOLO-15) is also kept in the Cache API, keyed by filters, data hash, Madrid day and deployment;
// its TTL never goes past Madrid midnight.
import { sanitizeFestival } from "./festivals.js";
import { listRumors } from "./rumors.js";
import { sanitizeProfile } from "./band-profile.js";
import { defaultRepository } from "./repository.js";
import { buildCoverage, buildReport, emptyCounters, durableMetrics, MAX_BODY, validateEvent } from "./metrics.js";
export { MetricsDO } from "./metrics.js";
import { buildVitalsReport, MAX_VITALS_BODY, validateVital } from "./vitals.js";
import { dateText, buildRobots, buildSitemap, concertNoscript, pageMeta, renderHead } from "./seo.js";
import { localizePath, stripLangPrefix } from "../web/src/shared/paths.ts";
import { SPECULATION_RULES } from "./speculation-rules.js";
import { CACHE_CONTROL, ICAL_CACHE_CONTROL, concertsCacheControl, storedCacheControl } from "./cache-control.js";
import { buildFeed, buildSalesFeed } from "./ical.js";
import { bandListing, homeExtras, homeListing, injectSsr, messageListing, styleExtras, styleListing, uiText } from "./ssr.js";
import { buildMusicEvent, jsonLdScript } from "./jsonld.js";
import { deliverFeedback, validateFeedback, verifyTurnstile } from "./feedback.js";
import { applySecurityHeaders } from "./security-headers.js";
import { MAX_REPORT_BYTES, normalizeReport } from "./csp-report.js";
import { SITE_ORIGIN } from "../web/src/site.js";
import { OPEN_END } from "../web/src/date-range.js";
import { filterConcerts as filterHome, filterOptions, hasFestivals, hasFilters, readFilters, sanitizeFilters, writeFilters } from "../web/src/filters.js";
import { aggregateMeta, filterConcerts, isHttps, isValidDate, parseIds, sanitizeConcert, todayInMadrid } from "./concerts.js";
import { fixedNow } from "./test-clock.js";

// Every JSON response carries nosniff so the browser does not reinterpret the content
const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "x-content-type-options": "nosniff",
};

function json(body, status, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...headers } });
}

const notFound = () => json({ error: "Not found" }, 404);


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
async function ok(request, body, cacheControl = CACHE_CONTROL) {
  const text = JSON.stringify(body);
  return respond(request, text, await etagOf(text), cacheControl);
}

// Same, from an already serialized body (fresh or coming from the edge cache)
function respond(request, text, etag, cacheControl) {
  const headers = { ...JSON_HEADERS, etag, "cache-control": cacheControl };
  if (matchesEtag(request.headers.get("if-none-match"), etag)) return new Response(null, { status: 304, headers });
  return new Response(request.method === "HEAD" ? null : text, { status: 200, headers });
}

// POST /api/events: anonymous favorites event, validated against an allowlist; never cached, no cookies
async function postEvent(request, repository, metrics) {
  const noStore = { "cache-control": "no-store" };
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, { allow: "POST", ...noStore });
  // Browsers mark requests from other sites: refuse them (cheap guard against cross-site spam)
  if (request.headers.get("sec-fetch-site") === "cross-site") return json({ error: "Forbidden" }, 403, noStore);
  if (!metrics) return json({ error: "Metrics unavailable" }, 503, noStore);
  if (Number(request.headers.get("content-length")) > MAX_BODY) return json({ error: "Body too large" }, 413, noStore);
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY) return json({ error: "Body too large" }, 413, noStore);
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: "Invalid JSON" }, 400, noStore);
  }
  const { event, error } = await validateEvent(body, async (slug) => Boolean(await repository.getBand(slug)));
  if (error) return json({ error }, 400, noStore);
  await metrics.record(event);
  return new Response(null, { status: 204, headers: noStore });
}

// POST /api/feedback (BOLO-79): suggest a band / report an error. Turnstile + honeypot; never cached, no cookies
const MAX_FEEDBACK_BODY = 2048;
async function postFeedback(request, env, fetchFn = fetch) {
  const noStore = { "cache-control": "no-store" };
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, { allow: "POST", ...noStore });
  if (request.headers.get("sec-fetch-site") === "cross-site") return json({ error: "Forbidden" }, 403, noStore);
  if (Number(request.headers.get("content-length")) > MAX_FEEDBACK_BODY) return json({ error: "Body too large" }, 413, noStore);
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_FEEDBACK_BODY) return json({ error: "Body too large" }, 413, noStore);
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: "Invalid JSON" }, 400, noStore);
  }
  const result = validateFeedback(body);
  // Honeypot relleno: 204 falso, sin verificar ni entregar
  if (!result.ok && result.honeypot) return new Response(null, { status: 204, headers: noStore });
  if (!result.ok) return json({ error: result.error }, 400, noStore);
  const verdict = await verifyTurnstile(result.token, env, fetchFn);
  if (verdict === "unconfigured") return json({ error: "Feedback unavailable" }, 503, noStore);
  if (verdict !== "ok") return json({ error: "Verification failed" }, verdict === "denied" ? 403 : 502, noStore);
  if (!env?.FEEDBACK_WEBHOOK_URL) return json({ error: "Feedback unavailable" }, 503, noStore);
  if (!(await deliverFeedback(result.value, env, fetchFn))) return json({ error: "Delivery failed" }, 502, noStore);
  return new Response(null, { status: 204, headers: noStore });
}

// POST /api/csp-report (BOLO-98): CSP violations, only logged to Workers Logs without personal data
async function postCspReport(request) {
  const noStore = { "cache-control": "no-store" };
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, { allow: "POST", ...noStore });
  if (request.headers.get("sec-fetch-site") === "cross-site") return json({ error: "Forbidden" }, 403, noStore);
  if (Number(request.headers.get("content-length")) > MAX_REPORT_BYTES) return json({ error: "Body too large" }, 413, noStore);
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_REPORT_BYTES) return json({ error: "Body too large" }, 413, noStore);
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    return json({ error: "Invalid JSON" }, 400, noStore);
  }
  for (const report of normalizeReport(payload)) console.log(JSON.stringify({ type: "csp-violation", ...report }));
  return new Response(null, { status: 204, headers: noStore });
}

// GET /api/metrics: public aggregated counters, short cache
async function getMetrics(request, repository, metrics, today) {
  if (request.method !== "GET" && request.method !== "HEAD") return json({ error: "Method not allowed" }, 405, { allow: "GET, HEAD" });
  // dataCoverage does not depend on the Durable Object: without the binding it is still served, with 0 visits
  const counters = metrics ? await metrics.counters() : emptyCounters();
  const report = await buildReport(counters, async (slug) => (await repository.getBand(slug))?.name ?? null);
  report.dataCoverage = buildCoverage(await repository.listAllConcerts(), today);
  return ok(request, report, "public, max-age=30, s-maxage=60, stale-while-revalidate=60");
}

// POST /api/vitals: one Core Web Vital (allowlist), added to a daily histogram; never cached, no cookies
async function postVital(request, metrics, today) {
  const noStore = { "cache-control": "no-store" };
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, { allow: "POST", ...noStore });
  if (request.headers.get("sec-fetch-site") === "cross-site") return json({ error: "Forbidden" }, 403, noStore);
  if (!metrics) return json({ error: "Metrics unavailable" }, 503, noStore);
  if (Number(request.headers.get("content-length")) > MAX_VITALS_BODY) return json({ error: "Body too large" }, 413, noStore);
  if (!/^application\/json\b/i.test(request.headers.get("content-type") ?? "")) return json({ error: "Content-Type must be application/json" }, 415, noStore);
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_VITALS_BODY) return json({ error: "Body too large" }, 413, noStore);
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: "Invalid JSON" }, 400, noStore);
  }
  const { vital, error } = validateVital(body);
  if (error) return json({ error }, 400, noStore);
  if ((await metrics.recordVital(vital, today)) === false) return json({ error: "Daily limit reached" }, 429, noStore);
  return new Response(null, { status: 204, headers: noStore });
}

// GET /api/vitals: p75 per day, route and device (needs a minimum of samples), short cache
async function getVitals(request, metrics) {
  if (request.method !== "GET" && request.method !== "HEAD") return json({ error: "Method not allowed" }, 405, { allow: "GET, HEAD" });
  const store = metrics?.vitals ? await metrics.vitals() : {};
  return ok(request, buildVitalsReport(store), "public, max-age=30, s-maxage=60, stale-while-revalidate=60");
}

// Parameters read by concerts(), in the fixed order of the cache key
function concertsCacheKey(url, dataVersion, today, deployment) {
  const q = url.searchParams;
  const key = new URLSearchParams();
  for (const name of ["band", "bandIds", "style", "city", "from", "to", "festivals"]) {
    if (q.has(name)) key.set(name, q.get(name));
  }
  key.set("v", dataVersion);
  key.set("d", today);
  key.set("c", deployment);
  return `${url.origin}/api/concerts?${key}`;
}

// GET/HEAD /api/concerts through the edge cache; any cache failure falls back to computing the answer
async function cachedConcerts(request, url, env, repository, now, cache) {
  const today = todayInMadrid(now);
  const cacheControl = concertsCacheControl(now);
  let key = null;
  if (cache && repository.dataVersion) {
    try {
      key = concertsCacheKey(url, await repository.dataVersion(), today, env?.CF_VERSION_METADATA?.id ?? "");
      // No client headers: conditional requests are answered here
      const hit = await cache.match(new Request(key));
      const etag = hit?.headers.get("etag");
      if (etag) return respond(request, await hit.text(), etag, cacheControl);
    } catch {
      // treated as a miss
    }
  }

  const body = await concerts(url, repository, today);
  if (body instanceof Response) return body; // 400: not cached
  const text = JSON.stringify(body);
  const etag = await etagOf(text);
  if (key) {
    try {
      const headers = { ...JSON_HEADERS, etag, "cache-control": storedCacheControl(now) };
      await cache.put(new Request(key), new Response(text, { status: 200, headers }));
    } catch {
      // not stored; the answer is still valid
    }
  }
  return respond(request, text, etag, cacheControl);
}

// Body of /api/concerts, or the 400 Response
async function concerts(url, repository, today) {
  const q = url.searchParams;
  const from = q.get("from");
  const to = q.get("to");
  if ((from !== null && !isValidDate(from)) || (to !== null && !isValidDate(to))) {
    return json({ error: "Invalid date" }, 400);
  }
  const festivals = q.get("festivals") ?? "include";
  if (!["include", "exclude", "only"].includes(festivals)) return json({ error: "Invalid festivals" }, 400);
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
    festivals,
  });
  const result = filterConcerts(list, { city: q.get("city"), to }).map(sanitizeConcert);

  // artist/sources only when the answer is about a single band (keeps the front working)
  const bands = await repository.listBands();
  const slug = band ?? (resolved ? (resolved.found.length === 1 ? resolved.found[0].slug : null) : bands.length === 1 ? bands[0].slug : null);
  const data = slug ? await repository.getBand(slug) : null;
  // Vista agregada: fecha y fuentes de los grupos que aportan conciertos
  const meta = data
    ? { updated_on: data.updated_on ?? null, sources: (data.sources ?? []).filter(isHttps) }
    : aggregateMeta((await repository.getBands([...new Set(result.map((x) => x.band?.slug).filter(Boolean))])).found);
  return {
    ...(resolved && { notFound: resolved.notFound }),
    artist: data?.name ?? null,
    updated_on: meta.updated_on,
    today,
    sources: meta.sources,
    concerts: result,
  };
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
      nextConcert: c ? { date: c.date, date_end: c.date_end, date_confirmed: c.date_confirmed, time: c.time, city: c.city, venue: c.venue, price: c.price, ticket_url: c.ticket_url } : null,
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
    ...sanitizeProfile(band),
    concerts: upcomingList.map(sanitizeConcert),
    related: (await repository.related(slug, { today })).map(({ slug, name, styles }) => ({ slug, name, styles })),
  });
}

// sitemap.xml and robots.txt: generated from the repository, with ETag like the API
async function textFile(request, pathname, repository, today) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD" } });
  }
  const isMap = pathname === "/sitemap.xml";
  const text = isMap
    ? buildSitemap({ bands: await repository.listBands().then((l) => Promise.all(l.map((b) => repository.getBand(b.slug)))), styles: await repository.listStyles(), concerts: (await repository.listAllConcerts()).filter((c) => (c.date_end ?? c.date) >= today), festivals: await repository.listFestivals() })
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

// /ical/bands/:slug.ics and /ical/favorites.ics?g= (BOLO-77): live calendars; cancelled concerts stay with STATUS:CANCELLED
async function icalFeed(request, url, repository, now) {
  const err = (status, message, headers = {}) => json({ error: message }, status, { "cache-control": "no-store", ...headers });
  if (request.method !== "GET" && request.method !== "HEAD") return err(405, "Method not allowed", { allow: "GET, HEAD" });
  const bandMatch = url.pathname.match(/^\/ical\/bands\/([^/]+)\.ics$/);
  let bandList;
  let sales = false;
  let name;
  let filename;
  if (bandMatch) {
    let slug;
    try {
      slug = decodeURIComponent(bandMatch[1]);
    } catch {
      return err(404, "Not found");
    }
    const band = await repository.getBand(slug);
    if (!band) return err(404, "Not found");
    bandList = [band];
    name = band.name;
    filename = `${band.slug}.ics`;
  } else if (url.pathname === "/ical/favorites.ics") {
    const { ids, error } = parseIds(url.searchParams.get("g"));
    if (error) return err(400, error);
    if (!ids?.length) return err(400, "Missing g");
    const { found } = await repository.getBands(ids);
    if (found.length === 0) return err(404, "Not found");
    bandList = found;
    name = "Bolometro";
    filename = "favorites.ics";
  } else if (url.pathname === "/ical/entradas.ics") {
    // BOLO-186: only the sale phases of every concert; ?city= (area ?? city, as /api/concerts) and ?g= narrow it down
    const { ids, error } = parseIds(url.searchParams.get("g"));
    if (error) return err(400, error);
    if (ids) bandList = (await repository.getBands(ids)).found;
    sales = true;
    name = "Bol\u00f3metro: entradas";
    filename = "entradas.ics";
  } else {
    return err(404, "Not found");
  }
  let all = await repository.listAllConcerts();
  if (bandList) {
    const slugs = new Set(bandList.map((b) => b.slug));
    all = all.filter((c) => slugs.has(c.band.slug));
  }
  if (sales && url.searchParams.get("city")) all = filterConcerts(all, { city: url.searchParams.get("city") });
  const text = (sales ? buildSalesFeed : buildFeed)({ name, now, concerts: all.map((c) => ({ band: c.band, slug: c.slug, concert: c })) });
  const etag = await etagOf(text);
  const headers = {
    "content-type": "text/calendar; charset=utf-8",
    "content-disposition": `inline; filename="${filename}"`,
    "x-content-type-options": "nosniff",
    etag,
    "cache-control": ICAL_CACHE_CONTROL,
  };
  if (matchesEtag(request.headers.get("if-none-match"), etag)) return new Response(null, { status: 304, headers });
  return new Response(request.method === "HEAD" ? null : text, { status: 200, headers });
}

// index.html with the metas of one band/style; unknown or malformed slug => generic metas + noindex
async function withMeta(request, asset, kind, rawSlug, repository, today, lang = "es") {
  let slug = null;
  try {
    slug = decodeURIComponent(rawSlug);
  } catch {
    // malformed: treated as unknown
  }
  let meta = notFoundMeta(lang);
  let status = 404; // unknown/malformed slug: real 404 (no soft 404); the front paints the page
  if (slug !== null && kind === "conciertos") {
    const c = await repository.getConcert(slug);
    if (c) {
      meta = pageMeta({ route: "concert", name: c.band.name, city: c.city, date: dateText(c, lang), slug, lang });
      meta.noscript = concertNoscript(c, lang);
      meta.jsonld = jsonLdScript(buildMusicEvent(sanitizeConcert(c), { origin: SITE_ORIGIN, today }));
      status = 200;
    }
  } else if (slug !== null && kind === "bands") {
    const band = await repository.getBand(slug);
    if (band) {
      meta = pageMeta({ route: "band", name: band.name, slug, lang });
      const list = (await repository.listConcerts({ from: today, band: slug })).map(sanitizeConcert);
      meta.noscript = "";
      meta.ssr = { lang, listing: bandListing({ band, styles: await repository.listStyles(), concerts: list, lang, today }) };
      status = 200;
    }
  } else if (slug !== null && kind === "festivals") {
    const f = (await repository.listFestivals()).find((x) => x.slug === slug);
    if (f) {
      meta = pageMeta({ route: "festival", name: f.name, slug, lang });
      status = 200;
    }
  } else if (slug !== null) {
    const style = (await repository.listStyles()).find((s) => s.slug === slug);
    if (style) {
      const name = style.name?.[lang] ?? style.name?.es ?? style.slug;
      meta = pageMeta({ route: "style", name, slug, lang });
      const concerts = (await repository.listConcerts({ style: slug, from: today })).map(sanitizeConcert);
      meta.noscript = "";
      meta.ssr = {
        lang,
        heading: name,
        listing: styleListing({ concerts, lang, today }),
        extras: styleExtras({ slug, bands: await repository.listBands(), styles: await repository.listStyles(), lang }),
      };
      status = 200;
    }
  }
  return withHtml(request, asset, meta, status);
}

// Unknown slugs and routes (BOLO-174): noindex, canonical of the language's home (as web/src/head.js) and the 404 text
function notFoundMeta(lang) {
  return {
    lang,
    noindex: true,
    alternates: [],
    title: uiText(lang, "notFoundTitle"),
    description: uiText(lang, "metaDescription"),
    url: SITE_ORIGIN + localizePath("/", lang),
    noscript: "",
    ssr: { lang, marker: false, heading: uiText(lang, "notFoundHeading"), listing: messageListing({ key: "notFoundText", lang }) },
  };
}

// /favorites (BOLO-174): only a shell, the list lives in the browser. The bilingual <noscript> stays.
function favoritesMeta(lang) {
  const ssr = { lang, marker: false, heading: uiText(lang, "favoritesHeading"), listing: messageListing({ key: "favoritesDescription", lang }) };
  return { ...pageMeta({ route: "favorites", lang }), ssr };
}

// Anything else comes from the assets; their HTML 404 page gets the language and text of the URL
async function assetOr404(request, env, lang) {
  if (request.method !== "GET" && request.method !== "HEAD") return env.ASSETS.fetch(request);
  // HEAD: asked as GET to have a body to rewrite (withHtml drops it)
  const res = await env.ASSETS.fetch(request.method === "HEAD" ? new Request(request, { method: "GET" }) : request);
  if (res.status === 404 && res.headers.get("content-type")?.startsWith("text/html")) return withHtml(request, res, notFoundMeta(lang), 404);
  return request.method === "HEAD" ? new Response(null, res) : res;
}

// Home (/ and /en): metas of the language, hreflang and the upcoming concerts in the HTML (BOLO-173)
// BOLO-175: the GET filters of the home, sanitized like in the SPA (fav, near and view need the browser)
async function homeFilters(url, repository, today) {
  const raw = readFilters(new URL(url).search);
  const all = (await repository.listConcerts({ from: today })).map(sanitizeConcert);
  const styles = await repository.listStyles();
  const options = filterOptions(all);
  const { city, style, from, to, q, hideFestivals } = sanitizeFilters(raw, { ...options, styles: styles.map((s) => s.slug), today });
  return { filters: { city, style, from, to, q, hideFestivals }, all, styles, ...options };
}

async function homePage(request, asset, repository, today, lang, { filters, all, styles, cities, metro }) {
  const meta = pageMeta({ route: "home", lang });
  const { style, ...rest } = filters;
  const byStyle = style ? (await repository.listConcerts({ from: today, style })).map(sanitizeConcert) : all;
  // filterConcerts expects the field names of the SPA view (web/src/view.js)
  const concerts = filterHome(byStyle.map((c) => ({ ...c, artist: c.band?.name ?? "", bandSlug: c.band?.slug ?? null, dateEnd: c.date_end ?? null })), rest);
  const form = { filters: { ...filters, to: filters.to === OPEN_END ? "" : filters.to }, cities, metro, styles, hasFestivals: hasFestivals(all) };
  meta.noscript = "";
  meta.ssr = {
    lang,
    listing: homeListing({ concerts, lang, today, form }),
    extras: homeExtras({ bands: await repository.listBands(), styles, lang }),
  };
  return withHtml(request, asset, meta);
}

// Home, band and style pages through the edge cache (BOLO-173/174). Only `vary` (the sanitized home filters) is part of the key.
// Without a deployment id nothing is cached: stale HTML would point to assets that no longer exist.
async function cachedPage(request, { env, repository, now, cache }, path, build, vary = "") {
  const browser = "public, max-age=0, must-revalidate";
  const deployment = env?.CF_VERSION_METADATA?.id;
  let key = null;
  if (cache && deployment && repository.dataVersion) {
    try {
      const q = new URLSearchParams({ v: await repository.dataVersion(), d: todayInMadrid(now), c: deployment, ...(vary && { f: vary }) });
      key = `${new URL(request.url).origin}${path}?${q}`;
      const hit = await cache.match(new Request(key));
      if (hit) {
        const headers = new Headers(hit.headers);
        headers.set("cache-control", browser);
        if (matchesEtag(request.headers.get("if-none-match"), headers.get("etag"))) return new Response(null, { status: 304, headers });
        return new Response(request.method === "HEAD" ? null : await hit.text(), { status: 200, headers });
      }
    } catch {
      // treated as a miss
    }
  }
  // Built as an unconditional GET so the body can be stored
  const full = await build(new Request(request.url));
  if (full.status !== 200) return build(request);
  const body = await full.text();
  const headers = new Headers(full.headers);
  if (key) {
    try {
      const stored = new Headers(headers);
      stored.set("cache-control", storedCacheControl(now));
      await cache.put(new Request(key), new Response(body, { status: 200, headers: stored }));
    } catch {
      // not stored; the answer is still valid
    }
  }
  if (matchesEtag(request.headers.get("if-none-match"), headers.get("etag"))) return new Response(null, { status: 304, headers });
  return new Response(request.method === "HEAD" ? null : body, { status: 200, headers });
}

// /speculationrules.json (BOLO-90): prerender rules announced by the Speculation-Rules header of the HTML responses
async function speculationRules(request) {
  const text = JSON.stringify(SPECULATION_RULES);
  const etag = await etagOf(text);
  const headers = { "content-type": "application/speculationrules+json", "x-content-type-options": "nosniff", etag, "cache-control": CACHE_CONTROL };
  if (matchesEtag(request.headers.get("if-none-match"), etag)) return new Response(null, { status: 304, headers });
  return new Response(request.method === "HEAD" ? null : text, { status: 200, headers });
}

// index.html with the given metas, ETag and revalidation headers
async function withHtml(request, asset, meta, status = 200) {
  let html = renderHead(await asset.text(), meta);
  if (meta.ssr) html = injectSsr(html, meta.ssr);
  const etag = await etagOf(html);
  const headers = new Headers(asset.headers);
  headers.delete("content-length");
  headers.set("etag", etag);
  headers.set("cache-control", "public, max-age=0, must-revalidate");
  headers.set("speculation-rules", '"/speculationrules.json"'); // BOLO-90: Firefox/Safari la ignoran
  if (status === 200 && matchesEtag(request.headers.get("if-none-match"), etag)) return new Response(null, { status: 304, headers });
  return new Response(request.method === "HEAD" ? null : html, { status, headers });
}

// Paths (unprefixed) the Worker serves as SPA; the rest under /en goes to the assets (404 page)
const isFrontRoute = (path) => /^\/(bands|styles|conciertos|festivals)\/[^/.]+\/?$/.test(path) || /^\/(favorites|entradas|rumores|metrics|accesibilidad|privacidad|sugerir|design)\/?$/.test(path) || path === "/";

/**
 * Handles a request. `options` lets tests inject the time and the repository.
 */
export async function handle(request, env, options = {}) {
  return applySecurityHeaders(await route(request, env, options), env);
}

async function route(request, env, { now = new Date(), repository = defaultRepository, metrics = durableMetrics(env), fetchFn = fetch, cache = globalThis.caches?.default } = {}) {
  const url = new URL(request.url);
  const { pathname } = url;

  if (pathname === "/speculationrules.json") return speculationRules(request);
  if (pathname === "/sitemap.xml" || pathname === "/robots.txt") return textFile(request, pathname, repository, todayInMadrid(now));

  if (pathname.startsWith("/ical/")) return icalFeed(request, url, repository, now);

  // /en and /en/...: English version of the front routes. The API, sitemap and robots have no prefix: /en/api/* is not an API.
  const { lang, path } = stripLangPrefix(pathname);
  if (lang === "en" && !isFrontRoute(path)) return assetOr404(request, env, lang);

  if (!pathname.startsWith("/api/")) {
    // Front routes (/, /bands/x, /styles/x): the SPA's index.html (asked as "/": ASSETS redirects "/index.html" to "/" with a 307); the front paints 404s for unknown slugs
    const page = path.match(/^\/(bands|styles|conciertos|festivals)\/([^/.]+)\/?$/);
    const favorites = /^\/favorites\/?$/.test(path);
    const tickets = /^\/entradas\/?$/.test(path);
    const rumorsPage = /^\/rumores\/?$/.test(path);
    const metricsPage = /^\/metrics\/?$/.test(path);
    const accessibility = /^\/accesibilidad\/?$/.test(path);
    const privacy = /^\/privacidad\/?$/.test(path);
    const suggest = /^\/sugerir\/?$/.test(path);
    const design = /^\/design\/?$/.test(path);
    const spa = page || favorites || tickets || rumorsPage || metricsPage || accessibility || privacy || suggest || design || path === "/";
    if (spa && (request.method === "GET" || request.method === "HEAD")) {
      // Always as GET: a HEAD asset has no body and would be cached as a blank page (withHtml drops the body for HEAD)
      const res = await env.ASSETS.fetch(new Request(new URL("/", url), { method: "GET", headers: request.headers }));
      if (res.status !== 200) return res;
      if (favorites) return withHtml(request, res, favoritesMeta(lang));
      if (tickets) return withHtml(request, res, pageMeta({ route: "tickets", lang }));
      if (rumorsPage) return withHtml(request, res, pageMeta({ route: "rumors", lang }));
      if (metricsPage) return withHtml(request, res, pageMeta({ route: "metrics", lang }));
      if (accessibility) return withHtml(request, res, pageMeta({ route: "accessibility", lang }));
      if (design) return withHtml(request, res, pageMeta({ route: "design", lang }));
      if (suggest) return withHtml(request, res, pageMeta({ route: "suggest", lang }));
      if (privacy) return withHtml(request, res, pageMeta({ route: "privacy", lang }));
      const today = todayInMadrid(now);
      const pages = { env, repository, now, cache };
      if (page) {
        if (page[1] !== "bands" && page[1] !== "styles") return withMeta(request, res, page[1], page[2], repository, today, lang);
        // res.clone(): the asset body may be read twice (non-200 answers)
        return cachedPage(request, pages, localizePath(`/${page[1]}/${page[2]}`, lang), (req) => withMeta(req, res.clone(), page[1], page[2], repository, today, lang));
      }
      // Without filter params the data is not needed to look up the cache
      const load = () => homeFilters(request.url, repository, today);
      const home = hasFilters(readFilters(url.search)) ? await load() : null;
      // Free text would create unbounded cache keys: a search is never cached
      return cachedPage(request, home?.filters.q ? { ...pages, cache: null } : pages, localizePath("/", lang),
        async (req) => homePage(req, res.clone(), repository, today, lang, home ?? await load()), home ? writeFilters(home.filters) : "");
    }
    return assetOr404(request, env, lang);
  }

  if (pathname === "/api/feedback") return postFeedback(request, env, fetchFn);
  if (pathname === "/api/events") return postEvent(request, repository, metrics);
  if (pathname === "/api/csp-report") return postCspReport(request);
  if (pathname === "/api/vitals") return request.method === "POST" ? postVital(request, metrics, todayInMadrid(now)) : request.method === "GET" || request.method === "HEAD" ? getVitals(request, metrics) : json({ error: "Method not allowed" }, 405, { allow: "GET, HEAD, POST" });
  if (pathname === "/api/metrics") return getMetrics(request, repository, metrics, todayInMadrid(now));

  const bandMatch = pathname.match(/^\/api\/bands\/([^/]+)$/);
  const relatedMatch = pathname.match(/^\/api\/bands\/([^/]+)\/related$/);
  const concertMatch = pathname.match(/^\/api\/concerts\/([^/]+)$/);
  const festivalMatch = pathname.match(/^\/api\/festivals\/([^/]+)$/);
  const known = ["/api/concerts", "/api/bands", "/api/styles", "/api/festivals", "/api/rumors"].includes(pathname) || festivalMatch || bandMatch || relatedMatch || concertMatch;
  if (!known) return notFound();

  if (request.method !== "GET" && request.method !== "HEAD") {
    return json({ error: "Method not allowed" }, 405, { allow: "GET, HEAD" });
  }

  const today = todayInMadrid(now);
  if (pathname === "/api/concerts") return cachedConcerts(request, url, env, repository, now, cache);
  if (pathname === "/api/bands") {
    const { ids, error } = parseIds(url.searchParams.get("ids"));
    if (error) return json({ error }, 400);
    return ids ? bandsByIds(request, ids, repository, today) : await ok(request, { bands: await repository.listBands() });
  }
  if (pathname === "/api/rumors") {
    const all = url.searchParams.get("all");
    if (all !== null && all !== "1" && all !== "0") return json({ error: "Invalid all" }, 400);
    return await ok(request, { rumors: listRumors(await repository.listRumors(), today, all === "1") });
  }
  if (pathname === "/api/festivals") return await ok(request, { festivals: (await repository.listFestivals()).map(sanitizeFestival) });
  if (festivalMatch) {
    let fslug;
    try { fslug = decodeURIComponent(festivalMatch[1]); } catch { return notFound(); }
    const f = await repository.getFestival(fslug);
    return f ? ok(request, { ...sanitizeFestival(f), lineup: f.lineup.map(sanitizeConcert) }) : notFound();
  }
  if (pathname === "/api/styles") return await ok(request, { styles: await stylesWithCounts(repository, today) });

  let slug;
  try {
    slug = decodeURIComponent((relatedMatch ?? bandMatch ?? concertMatch)[1]);
  } catch {
    return notFound();
  }
  if (concertMatch) {
    const c = await repository.getConcert(slug);
    return c ? ok(request, sanitizeConcert(c)) : notFound();
  }
  if (relatedMatch) {
    const related = await repository.related(slug, { today });
    return related ? await ok(request, { slug, related }) : notFound();
  }
  return bandDetail(request, slug, repository, today);
}

// Estilos con `concerts`: nº de conciertos futuros (incluye los de los subestilos)
async function stylesWithCounts(repository, today) {
  const styles = await repository.listStyles();
  return Promise.all(styles.map(async (s) => ({
    ...s,
    concerts: (await repository.listConcerts({ style: s.slug, from: today })).length,
  })));
}

export default {
  fetch(request, env) {
    // BOLO-233: only the local e2e fix the time; in production `options` stays empty
    const now = fixedNow(env, request.url);
    return handle(request, env, now ? { now } : {});
  },
};
