// Worker entry point: /api/* is handled here; everything else is served by env.ASSETS (dist/, Vite output).
//
// API (GET/HEAD, JSON):
//   /api/concerts?band=&style=&city=&from=&to=  upcoming concerts of all bands (each with band:{slug,name}).
//        style includes its descendants; city is an exact match ignoring case/accents; from is never before
//        today (Madrid); to is inclusive; invalid dates => 400. artist/sources only when it is about one band.
//   /api/bands          list of bands {slug,name,styles}
//   /api/bands/:slug    one band with its upcoming concerts and related bands
//   /api/bands/:slug/related  top 5 related bands {slug,name,styles,score,reasons}; 404 if unknown.
//        score = 3 same primary style + 2 per primary found in the other's secondary + 1 per shared
//        secondary + 1 if both play the same city within 90 days (future concerts); ties: shared styles, name, slug
//   /api/styles         list of styles
import { defaultRepository } from "./repository.js";
import { filterConcerts, isHttps, isValidDate, sanitizeConcert, todayInMadrid } from "./concerts.js";

// Every JSON response carries nosniff so the browser does not reinterpret the content
const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "x-content-type-options": "nosniff",
};

function json(body, status, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...headers } });
}

const notFound = () => json({ error: "Not found" }, 404);

// 200 response (no body for HEAD) with cache
function ok(request, body) {
  return new Response(request.method === "HEAD" ? null : JSON.stringify(body), {
    status: 200,
    headers: { ...JSON_HEADERS, "cache-control": "public, max-age=300" },
  });
}

async function concerts(request, url, repository, today) {
  const q = url.searchParams;
  const from = q.get("from");
  const to = q.get("to");
  if ((from !== null && !isValidDate(from)) || (to !== null && !isValidDate(to))) {
    return json({ error: "Invalid date" }, 400);
  }
  const band = q.get("band") || undefined;
  const list = await repository.listConcerts({
    from: from && from > today ? from : today,
    band,
    style: q.get("style") || undefined,
  });
  const result = filterConcerts(list, { city: q.get("city"), to }).map(sanitizeConcert);

  // artist/sources only when the answer is about a single band (keeps the front working)
  const bands = await repository.listBands();
  const slug = band ?? (bands.length === 1 ? bands[0].slug : null);
  const data = slug ? await repository.getBand(slug) : null;
  return ok(request, {
    artist: data?.name ?? null,
    updated_on: data?.updated_on ?? null,
    today,
    sources: (data?.sources ?? []).filter(isHttps),
    concerts: result,
  });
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

/**
 * Handles a request. `options` lets tests inject the time and the repository.
 */
export async function handle(request, env, { now = new Date(), repository = defaultRepository } = {}) {
  const url = new URL(request.url);
  const { pathname } = url;

  if (!pathname.startsWith("/api/")) {
    // Front routes (/, /bands/x, /styles/x): the SPA's index.html (asked as "/": ASSETS redirects "/index.html" to "/" with a 307); the front paints 404s for unknown slugs
    const spa = /^\/(bands|styles)\/[^/.]+\/?$/.test(pathname) || pathname === "/";
    if (spa && (request.method === "GET" || request.method === "HEAD")) {
      return env.ASSETS.fetch(new Request(new URL("/", url), request));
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
  if (pathname === "/api/bands") return ok(request, { bands: await repository.listBands() });
  if (pathname === "/api/styles") return ok(request, { styles: await repository.listStyles() });

  let slug;
  try {
    slug = decodeURIComponent((relatedMatch ?? bandMatch)[1]);
  } catch {
    return notFound();
  }
  if (relatedMatch) {
    const related = await repository.related(slug, { today });
    return related ? ok(request, { slug, related }) : notFound();
  }
  return bandDetail(request, slug, repository, today);
}

export default {
  fetch(request, env) {
    return handle(request, env);
  },
};
