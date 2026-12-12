// Minimal service worker (BOLO-179), no push. vite.config.js fills in the version and the precache list.
const CACHE = "bolo-__SW_VERSION__";
const PRECACHE = ["__SW_PRECACHE__"];
const HOMES = ["/", "/en"];
// Only without a query: favorites (bandIds, ids) and filters are not stored
const DATA = ["/api/concerts", "/api/bands", "/api/styles"];
const STATIC = /^\/(assets|fonts|icons)\//;

const storable = (res) => res.status === 200 && !res.redirected;

// A cache failure (quota, truncated body) never breaks or delays what the network answered
function put(event, key, res) {
  if (!storable(res)) return;
  const copy = res.clone();
  event.waitUntil(caches.open(CACHE).then((cache) => cache.put(key, copy)).catch(() => {}));
}
const match = async (key) => {
  try {
    return await (await caches.open(CACHE)).match(key, { ignoreVary: true });
  } catch {
    return undefined;
  }
};

async function precache() {
  const cache = await caches.open(CACHE);
  try {
    await Promise.all([...PRECACHE, ...HOMES, ...DATA].map(async (url) => {
      const res = await fetch(url, { cache: "reload" });
      if (!storable(res)) throw new Error(`precache ${url}: ${res.status}`);
      await cache.put(url, res);
    }));
  } catch (error) {
    await caches.delete(CACHE); // never leave a half-filled cache
    throw error;
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((n) => n.startsWith("bolo-") && n !== CACHE).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

// The copy is used only when fetch rejects (no network); a 4xx/5xx is returned as is
async function home(event, path, search) {
  const { request } = event;
  try {
    const res = await fetch(request);
    if (!search) put(event, path, res);
    return res;
  } catch (error) {
    const hit = await match(path);
    if (hit) return hit;
    throw error;
  }
}

async function data(event, path) {
  const { request } = event;
  try {
    // no-cache: the HTTP cache must not pass a copy off as live data
    const res = await fetch(request, { cache: "no-cache" });
    put(event, path, res);
    return res;
  } catch (error) {
    const hit = await match(path);
    if (!hit) throw error;
    const headers = new Headers(hit.headers);
    headers.set("x-bolo-offline", "1"); // the front says it is a copy
    return new Response(hit.body, { status: hit.status, headers });
  }
}

async function page(request) {
  try {
    return await fetch(request);
  } catch (error) {
    const hit = await match("/offline");
    if (hit) return hit;
    throw error;
  }
}

async function asset(event) {
  const { request } = event;
  const hit = await match(request);
  if (hit) return hit;
  const res = await fetch(request);
  put(event, request, res);
  return res;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  const path = url.pathname;
  if (request.mode === "navigate") {
    // /metrics and /ical/ stay out of the service worker
    if (path === "/metrics" || path.startsWith("/ical/")) return;
    event.respondWith(HOMES.includes(path) ? home(event, path, url.search) : page(request));
  } else if (DATA.includes(path) && !url.search) {
    event.respondWith(data(event, path));
  } else if (STATIC.test(path)) {
    event.respondWith(asset(event));
  }
});
