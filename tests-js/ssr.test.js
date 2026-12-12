// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { handle } from "../worker/index.js";
import { bandListing, homeListing, injectSsr, ticketUrl } from "../worker/ssr.js";
import { loadAndRender } from "../web/src/app.js";

const PAGE = readFileSync("web/index.html", "utf8");
const today = "2027-03-10";
const concert = (extra = {}) => ({ slug: "a-1", date: "2027-04-02", time: "21:00", city: "Madrid", venue: "Sala X", ticket_url: "https://t.example/1", band: { slug: "alfa", name: "Alfa" }, ...extra });
const dom = (s) => new DOMParser().parseFromString(s, "text/html");

describe("templates", () => {
  it("escapes hostile data and adds nothing inline", () => {
    const evil = `<img src=x onerror=1>"$&`;
    const out = homeListing({ concerts: [concert({ city: evil, venue: evil, band: { slug: evil, name: evil }, ticket_url: "javascript:alert(1)" })], lang: "es", today });
    const d = dom(out);
    expect(d.querySelector("img, script, [style], [onerror]")).toBeNull();
    expect(d.querySelector("strong").textContent).toBe(evil);
    expect(out).not.toContain("javascript:");
    expect(injectSsr(PAGE, { listing: out, lang: "es" })).toContain(out);
  });

  it.each([
    [{}, true], [{ status: "cancelled" }, false], [{ status: "postponed" }, false], [{ status: "sold_out" }, false],
    [{ ticket_check: { availability: "sold_out" } }, false], [{ ticket_check: { state: "broken" } }, false],
    [{ ticket_check: { state: "mismatch" } }, false], [{ ticket_url: "http://t.example" }, false],
  ])("ticket link %j -> %s", (extra, shown) => expect(ticketUrl(concert(extra)) !== null).toBe(shown));

  it("translates, puts an ongoing festival in the current month and handles no concerts", () => {
    const fest = concert({ date: "2027-02-27", date_end: "2027-03-12", time: null, doors: "18:00" });
    const d = dom(homeListing({ concerts: [fest], lang: "en", today }));
    expect(d.querySelector(".month-name").textContent).toBe("March");
    expect(d.querySelector(".time-info").textContent).toBe("Doors 18:00");
    const empty = bandListing({ band: { name: "Alfa" }, styles: [], concerts: [], lang: "es", today });
    expect(empty).toContain("Este grupo no tiene conciertos pr\u00f3ximos.");
  });

  it("the English index is translated and not busy", () => {
    const d = dom(injectSsr(PAGE, { listing: "<p>x</p>", lang: "en" }));
    expect(d.querySelector(".skip-link").textContent).toBe("Skip to content");
    expect(d.querySelector("#listing").getAttribute("aria-busy")).toBe("false");
    expect(d.querySelector("#listing").hasAttribute("data-ssr")).toBe(true);
  });
});

const list = [concert(), concert({ slug: "a-2", date: "2027-05-01", city: "Bilbao", venue: "Sala Y", ticket_url: "https://t.example/2" })];
const band = { slug: "alfa", name: "Alfa", styles: { primary: "rock", secondary: [] } };
const repository = {
  dataVersion: async () => "v1",
  listConcerts: async () => list,
  listBands: async () => [band],
  getBand: async (s) => (s === "alfa" ? band : null),
  listStyles: async () => [{ slug: "rock", name: { es: "Rock", en: "Rock" } }],
};
const memory = () => {
  const map = new Map();
  return { map, match: async (r) => map.get(r.url)?.clone(), put: async (r, res) => void map.set(r.url, res) };
};
const get = (path, { cache, id = "d1", now = "2027-03-10T12:00:00Z", ...init } = {}) =>
  handle(new Request(`https://x.test${path}`, init), {
    ASSETS: { fetch: async () => new Response(PAGE, { headers: { "content-type": "text/html" } }) },
    ...(id && { CF_VERSION_METADATA: { id } }),
  }, { repository, cache, now: new Date(now) });

describe("Worker", () => {
  it.each(["/", "/en", "/bands/alfa", "/en/bands/alfa"])("%s includes the concerts", async (path) => {
    const res = await get(path);
    const d = dom(await res.text());
    expect(res.status).toBe(200);
    expect(d.querySelectorAll("#listing li.concert")).toHaveLength(2);
    expect(d.querySelector("noscript").textContent).toBe("");
  });

  it.each(["/", "/bands/alfa"])("%s: a HEAD on a cold cache does not store a blank page", async (path) => {
    const cache = memory();
    // Like the real assets: a HEAD answer has no body
    const env = {
      ASSETS: { fetch: async (r) => new Response(r.method === "HEAD" ? null : PAGE, { headers: { "content-type": "text/html" } }) },
      CF_VERSION_METADATA: { id: "d1" },
    };
    const ask = (method) => handle(new Request(`https://x.test${path}`, { method }), env, { repository, cache, now: new Date("2027-03-10T12:00:00Z") });
    expect(await (await ask("HEAD")).text()).toBe("");
    expect(dom(await (await ask("GET")).text()).querySelectorAll("#listing li.concert")).toHaveLength(2);
  });

  it("unknown slug: 404, noindex, not cached", async () => {
    const cache = memory();
    const res = await get("/bands/nadie", { cache });
    expect(res.status).toBe(404);
    expect(await res.text()).toContain('content="noindex"');
    expect(cache.map.size).toBe(0);
  });

  it("cache: hit, key by path, day and deployment, 304, HEAD, nothing without id", async () => {
    const cache = memory();
    const first = await get("/", { cache });
    const spy = vi.spyOn(repository, "listConcerts");
    const hit = await get("/?city=x", { cache });
    expect(spy).not.toHaveBeenCalled();
    expect(await hit.text()).toBe(await first.text());
    expect(hit.headers.get("cache-control")).toBe("public, max-age=0, must-revalidate");
    expect(hit.headers.get("speculation-rules")).toBeTruthy();
    expect(hit.headers.get("content-security-policy-report-only")).toBeTruthy();
    const not = await get("/", { cache, headers: { "if-none-match": first.headers.get("etag") } });
    expect(not.status).toBe(304);
    expect(await (await get("/", { cache, method: "HEAD" })).text()).toBe("");
    await get("/en", { cache });
    await get("/", { cache, id: "d2" });
    await get("/", { cache, now: "2027-03-11T12:00:00Z" });
    expect(cache.map.size).toBe(4);
    await get("/", { cache, id: "" });
    expect(cache.map.size).toBe(4);
    spy.mockRestore();
  });
});

describe("client", () => {
  let box;
  beforeEach(() => {
    document.body.innerHTML = '<div id="listing" data-ssr></div>';
    box = document.getElementById("listing");
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("parity: band, date, venue, city and tickets match the SPA", async () => {
    const rows = (root) => [...root.querySelectorAll("li.concert")].map((li) => [
      li.querySelector("h3.band a").getAttribute("href"), li.querySelector("h3.band a").textContent,
      li.querySelector("time").getAttribute("datetime"), li.querySelector(".place").textContent,
      [...li.querySelectorAll("a")].map((a) => a.href).find((h) => h.startsWith("https://t.example")),
    ]);
    const server = rows(dom(homeListing({ concerts: list, lang: "es", today })));
    await loadAndRender(box, async () => ({ today, sources: [], concerts: list }), { linkBands: true });
    expect(rows(box)).toEqual(server);
  });

  it("a failed load keeps the HTML and adds a single notice, also after retrying", async () => {
    box.innerHTML = "<p id=ssr>content</p>";
    const fail = async () => { throw new Error("x"); };
    await loadAndRender(box, fail);
    expect(box.querySelector("#ssr")).not.toBeNull();
    box.querySelector(".stale button").click();
    await new Promise((r) => setTimeout(r));
    expect(box.querySelector("#ssr")).not.toBeNull();
    expect(box.querySelectorAll(".stale")).toHaveLength(1);
  });
});
