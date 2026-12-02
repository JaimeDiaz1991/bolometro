// Worker entry point: /api/* is handled here; everything else is served by env.ASSETS (dist/, Vite output).
import defaultData from "../data/concerts-itaca-band.json";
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
 * Handles a request. `options` lets tests inject the time and the data.
 */
export async function handle(request, env, { now = new Date(), data = defaultData } = {}) {
  const { pathname } = new URL(request.url);

  if (pathname === "/api/concerts") {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return json({ error: "Method not allowed" }, 405, { allow: "GET, HEAD" });
    }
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
