// Worker entry point: /api/* is handled here; everything else is served by env.ASSETS (dist/, Vite output).
import { defaultRepository } from "./repository.js";
import { concertsResponse, todayInMadrid } from "./concerts.js";

// Every JSON response carries nosniff so the browser does not reinterpret the content
const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "x-content-type-options": "nosniff",
};

function json(body, status, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...headers } });
}

/**
 * Handles a request. `options` lets tests inject the time and the repository.
 */
export async function handle(request, env, { now = new Date(), repository = defaultRepository } = {}) {
  const { pathname } = new URL(request.url);

  if (pathname === "/api/concerts") {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return json({ error: "Method not allowed" }, 405, { allow: "GET, HEAD" });
    }
    // The endpoint has no band parameter yet: it answers with the first band of the repository (multi-band: later ticket)
    const [first] = await repository.listBands();
    const data = first ? await repository.getBand(first.slug) : { name: null, updated_on: null, concerts: [] };
    const body = JSON.stringify(concertsResponse(data, todayInMadrid(now)));
    return new Response(request.method === "HEAD" ? null : body, {
      status: 200,
      headers: { ...JSON_HEADERS, "cache-control": "public, max-age=300" },
    });
  }

  if (pathname.startsWith("/api/")) {
    return json({ error: "Not found" }, 404);
  }

  return env.ASSETS.fetch(request);
}

export default {
  fetch(request, env) {
    return handle(request, env);
  },
};
