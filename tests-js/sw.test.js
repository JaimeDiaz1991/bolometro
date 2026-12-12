// BOLO-179: web/sw/sw.js executed with fake self/caches/fetch.
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { buildServiceWorker, serviceWorkerPlugin } from "../vite.config.js";

const ORIGIN = "https://example.test";
const source = readFileSync("web/sw/sw.js", "utf-8");
const absolute = (key) => new URL(typeof key === "string" ? key : key.url, ORIGIN).href;

let listeners, stores, online, status, calls;

const caches = {
  async open(name) {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name);
    return {
      put: async (key, res) => void store.set(absolute(key), res),
      match: async (key) => store.get(absolute(key))?.clone(),
    };
  },
  keys: async () => [...stores.keys()],
  delete: async (name) => stores.delete(name),
};
const fakeFetch = async (input) => {
  const url = absolute(input);
  calls.push(url);
  if (!online) throw new TypeError("offline");
  return new Response(`net ${url.slice(ORIGIN.length)}`, { status: status(url) });
};

async function fire(type, props = {}) {
  const waits = [];
  let response;
  listeners[type]({ ...props, waitUntil: (p) => waits.push(p), respondWith: (p) => (response = p) });
  const answer = response && (await response);
  await Promise.all(waits);
  return answer;
}
const request = (path, { method = "GET", mode = "cors" } = {}) => ({ url: new URL(path, ORIGIN).href, method, mode });
const get = (path, options) => fire("fetch", { request: request(path, options) });
const navigate = (path) => get(path, { mode: "navigate" });

beforeEach(async () => {
  listeners = {};
  stores = new Map([["bolo-old", new Map()], ["other", new Map()]]);
  online = true;
  status = () => 200;
  calls = [];
  const self = {
    addEventListener: (type, fn) => (listeners[type] = fn),
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
    location: { origin: ORIGIN },
  };
  const code = buildServiceWorker(source, "v1", ["/assets/a.js", "/offline", "/offline.css"]);
  new Function("self", "caches", "fetch", code)(self, caches, fakeFetch);
});

describe("service worker", () => {
  it("precaches the list, the home pages and the agenda; activate drops old bolo-* caches", async () => {
    await fire("install");
    await fire("activate");
    expect([...stores.keys()].sort()).toEqual(["bolo-v1", "other"]);
    const cached = [...stores.get("bolo-v1").keys()].map((u) => u.slice(ORIGIN.length));
    expect(cached).toEqual(expect.arrayContaining(["/", "/en", "/api/concerts", "/api/bands", "/api/styles", "/assets/a.js", "/offline"]));
  });

  it("a failing cache never breaks what the network answered", async () => {
    await fire("install");
    const { open } = caches;
    const broken = async () => { throw new Error("quota"); };
    caches.open = async () => ({ put: broken, match: broken });
    try {
      for (const path of ["/", "/api/concerts", "/assets/b.js"]) {
        const res = await get(path, { mode: path === "/" ? "navigate" : "cors" });
        expect(await res.text()).toBe(`net ${path}`);
        expect(res.headers.get("x-bolo-offline")).toBeNull();
      }
    } finally {
      caches.open = open;
    }
  });

  it("a failed precache entry fails the install and leaves no half cache", async () => {
    status = (url) => (url.endsWith("/api/bands") ? 500 : 200);
    await expect(fire("install")).rejects.toThrow();
    expect(stores.has("bolo-v1")).toBe(false);
  });

  it("offline: home copy (query ignored), marked API copy, offline page elsewhere", async () => {
    await fire("install");
    online = false;
    expect(await (await navigate("/?city=x")).text()).toBe("net /");
    expect(await (await navigate("/en")).text()).toBe("net /en");
    const api = await get("/api/concerts");
    expect(api.headers.get("x-bolo-offline")).toBe("1");
    expect(await api.text()).toBe("net /api/concerts");
    expect(await (await navigate("/bands/x")).text()).toBe("net /offline");
    expect(await (await get("/assets/a.js")).text()).toBe("net /assets/a.js");
  });

  it("online: network first, errors returned as they are and not stored", async () => {
    await fire("install");
    status = () => 503;
    const api = await get("/api/concerts");
    expect(api.status).toBe(503);
    expect(api.headers.get("x-bolo-offline")).toBeNull();
    expect((await navigate("/")).status).toBe(503);
    online = false;
    expect((await get("/api/concerts")).status).toBe(200);
    expect((await navigate("/")).status).toBe(200);
  });

  it("does not store navigations with a query or to other routes", async () => {
    await navigate("/?q=a");
    await navigate("/bands/x");
    expect(stores.get("bolo-v1")?.size ?? 0).toBe(0);
  });

  it("leaves POST, metrics, favorites, feeds and other origins alone", async () => {
    for (const path of ["/api/concerts?bandIds=a", "/api/bands?ids=a", "/api/metrics", "/api/vitals", "/ical/favorites.ics?g=a", "https://challenges.cloudflare.com/x.js"]) {
      expect(await get(path), path).toBeUndefined();
    }
    expect(await get("/api/events", { method: "POST" })).toBeUndefined();
    expect(await get("/metrics", { mode: "navigate" })).toBeUndefined();
    expect(calls).toEqual([]);
  });
});

describe("build plugin", () => {
  const build = (asset) => {
    let out;
    serviceWorkerPlugin().generateBundle.call({ emitFile: (f) => (out = f) }, {}, { [asset]: {} });
    return out;
  };

  it("emits sw.js without placeholders, with the real assets and a version that follows them", () => {
    const a = build("assets/index-a.js");
    expect(a.fileName).toBe("sw.js");
    expect(a.source).not.toMatch(/__SW_/);
    expect(a.source).toContain('"/assets/index-a.js"');
    expect(a.source).toContain('"/offline"');
    expect(a.source).not.toBe(build("assets/index-b.js").source.replace("index-b", "index-a"));
  });
});
