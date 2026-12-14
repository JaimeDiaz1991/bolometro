import { readFilters, sanitizeFilters } from "../web/src/filters.js";
// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { handle } from "../worker/index.js";
import { bandListing, homeListing, injectSsr, styleListing, ticketUrl } from "../worker/ssr.js";
import { hydrateIslands } from "../web/src/islands.js";
import { favorites } from "../web/src/favorites.js";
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

describe("style, favorites and 404 (BOLO-174)", () => {
  const styles = [
    { slug: "rock", name: { es: "Rock", en: "Rock" } },
    { slug: "metal", parent: "rock", name: { es: "Metal pesado", en: "Heavy metal" } },
    { slug: "doom", parent: "metal", name: { es: "Doom", en: "Doom" } },
  ];
  const beta = { slug: "beta", name: `<img src=x onerror=1>`, styles: { primary: "doom", secondary: [] } };
  const repo = { ...repository, listStyles: async () => styles, listBands: async () => [band, beta] };
  const ask = (path, { cache, asset, ...init } = {}) =>
    handle(new Request(`https://x.test${path}`, init), {
      ASSETS: { fetch: asset ?? (async (r) => (new URL(r.url).pathname === "/" ? new Response(PAGE, { headers: { "content-type": "text/html" } }) : new Response(r.method === "HEAD" ? null : PAGE, { status: 404, headers: { "content-type": "text/html; charset=utf-8" } }))) },
      CF_VERSION_METADATA: { id: "d1" },
    }, { repository: repo, cache, now: new Date("2027-03-10T12:00:00Z") });
  const hreflangs = (d) => [...d.querySelectorAll('link[rel="alternate"][hreflang]')].map((l) => l.getAttribute("hreflang"));
  const h1 = (d) => d.querySelector('[data-i18n="heading"]').textContent;

  it.each([["", "es", "Metal pesado", "Estilo padre"], ["/en", "en", "Heavy metal", "Parent style"]])("style page %s", async (prefix, lang, name, parent) => {
    const spy = vi.spyOn(repo, "listConcerts");
    const res = await ask(`${prefix}/styles/metal`);
    const d = dom(await res.text());
    expect(res.status).toBe(200);
    expect(spy).toHaveBeenCalledWith({ style: "metal", from: today });
    spy.mockRestore();
    expect(d.documentElement.getAttribute("lang")).toBe(lang);
    expect(hreflangs(d)).toEqual(["es", "en", "x-default"]);
    expect(d.querySelector('link[rel="canonical"]').getAttribute("href")).toContain(`${prefix}/styles/metal`);
    expect(h1(d)).toBe(name);
    expect(d.querySelector("#listing").hasAttribute("data-ssr")).toBe(true);
    expect(d.querySelectorAll("#listing li.concert h3.band a")).toHaveLength(2);
    expect(d.querySelector("#extras h2").textContent).toBe(parent);
    expect([...d.querySelectorAll("#extras a")].map((a) => a.getAttribute("href"))).toEqual(
      ["/styles/rock", "/styles/doom", "/bands/beta", prefix || "/"].map((h, i) => (i < 3 ? prefix + h : h)));
    expect(d.querySelector("img:not(.brand-mark), [onerror]")).toBeNull();
    expect(d.querySelector("noscript").textContent).toBe("");
  });

  it("style without concerts, cached by path; unknown style not cached", async () => {
    const cache = memory();
    const spy = vi.spyOn(repo, "listConcerts").mockResolvedValue([]);
    expect(await (await ask("/styles/rock", { cache })).text()).toContain("Este estilo no tiene conciertos pr\u00f3ximos.");
    await ask("/styles/rock", { cache });
    expect(spy).toHaveBeenCalledTimes(1);
    expect((await ask("/styles/nope", { cache })).status).toBe(404);
    expect(cache.map.size).toBe(1);
    spy.mockRestore();
  });

  it.each([["/favorites", "es", "Mis favoritos", "/"], ["/en/favorites", "en", "My favorites", "/en"]])("%s is a shell without user data", async (path, lang, heading, home) => {
    const res = await ask(path);
    const d = dom(await res.text());
    expect(res.status).toBe(200);
    expect(d.documentElement.getAttribute("lang")).toBe(lang);
    expect(d.querySelector('meta[name="robots"]').getAttribute("content")).toBe("noindex");
    expect(hreflangs(d)).toEqual([]);
    expect(h1(d)).toBe(heading);
    expect(d.querySelector("#listing p.empty").textContent).not.toBe("");
    expect(d.querySelector("#listing a").getAttribute("href")).toBe(home);
    expect(d.querySelector("#listing").hasAttribute("data-ssr")).toBe(false);
    expect(d.querySelector("#listing li")).toBeNull();
    expect(d.querySelector("noscript").textContent).not.toBe("");
  });

  it.each(["/styles/nope", "/bands/nope", "/inventada", "/en/styles/nope", "/en/otra", "/en/bands/%E0%A4%A"])("404 %s", async (path) => {
    const en = path.startsWith("/en");
    const res = await ask(path);
    const d = dom(await res.text());
    expect(res.status).toBe(404);
    expect(d.documentElement.getAttribute("lang")).toBe(en ? "en" : "es");
    expect(d.querySelector('meta[name="robots"]').getAttribute("content")).toBe("noindex");
    expect(hreflangs(d)).toEqual([]);
    expect(h1(d)).toBe(en ? "Page not found" : "P\u00e1gina no encontrada");
    expect(d.querySelector("#listing a").getAttribute("href")).toBe(en ? "/en" : "/");
    expect(d.querySelector("#listing").hasAttribute("data-ssr")).toBe(false);
    const head = await ask(path, { method: "HEAD" });
    expect(head.status).toBe(404);
    expect(await head.text()).toBe("");
  });

  it("non-HTML 404s and other asset answers pass through", async () => {
    for (const [status, type] of [[404, "text/plain"], [200, "text/html"]]) {
      const res = await ask("/x.png", { asset: async () => new Response("raw", { status, headers: { "content-type": type } }) });
      expect([res.status, await res.text()]).toEqual([status, "raw"]);
    }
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

describe("favorite islands (BOLO-176)", () => {
  const evil = `A"<b>&`;
  const shows = [concert({ band: { slug: "alfa", name: evil } })];
  const styles = [{ slug: "rock", name: { es: "Rock", en: "Rock" } }];
  const mount = (out) => {
    document.body.innerHTML = `<div id="listing" data-ssr tabindex="-1">${out}</div>`;
    return document.getElementById("listing");
  };
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it.each(["es", "en"])("server HTML has escaped empty slots and no button (%s)", (lang) => {
    const pages = [
      [homeListing({ concerts: shows, lang, today }), "concert"],
      [styleListing({ concerts: shows, lang, today }), "concert"],
      [bandListing({ band: { slug: "alfa", name: evil }, styles, concerts: shows, lang, today }), "band"],
    ];
    for (const [out, source] of pages) {
      const slots = dom(out).querySelectorAll('[data-island="fav"]');
      expect(slots).toHaveLength(1); // band rows have no heart, as in the SPA
      expect({ ...slots[0].dataset }).toEqual({ island: "fav", slug: "alfa", name: evil, source });
      expect(slots[0].children).toHaveLength(0);
      expect(dom(out).querySelector("button.fav")).toBeNull();
    }
  });

  it("the heart saves the favorite, hydrates once and survives a failed load", async () => {
    const box = mount(homeListing({ concerts: shows, lang: "es", today }));
    hydrateIslands(box);
    hydrateIslands(box);
    expect(box.querySelectorAll("button.fav")).toHaveLength(1);
    await loadAndRender(box, async () => { throw new Error("x"); }, { linkBands: true });
    const button = box.querySelector("button.fav");
    button.click();
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(favorites.list()).toContain("alfa");
  });

  it("keeps the focus on the heart when the SPA replaces the HTML", async () => {
    const box = mount(homeListing({ concerts: shows, lang: "es", today }));
    hydrateIslands(box);
    const before = box.querySelector("button.fav");
    before.focus();
    await loadAndRender(box, async () => ({ today, sources: [], concerts: shows }), { linkBands: true });
    expect(before.isConnected).toBe(false);
    expect(document.activeElement.matches('button.fav[data-slug="alfa"]')).toBe(true);
  });

  it("keeps the focus on the same row of a band with several shows", async () => {
    const two = [...shows, { ...shows[0], slug: "a-2", date: "2027-06-01" }];
    const box = mount(homeListing({ concerts: two, lang: "es", today }));
    hydrateIslands(box);
    box.querySelectorAll("button.fav")[1].focus();
    await loadAndRender(box, async () => ({ today, sources: [], concerts: two }), { linkBands: true });
    const row = document.activeElement.closest("li.concert");
    expect(row.querySelector("time.date-block").getAttribute("datetime")).toBe("2027-06-01");
  });
});

describe("no-JS filter form (BOLO-175)", () => {
  const shows = [
    concert(),
    concert({ slug: "a-2", date: "2027-05-01", city: "Getafe", area: "Bilbao", venue: "Sala Y" }),
    concert({ slug: "b-1", date: "2027-05-28", date_end: "2027-06-03", city: "Burgos", venue: "Campa", festival: "fest", band: { slug: "beta", name: "Beta" } }),
  ];
  const repo = {
    ...repository,
    listConcerts: async ({ style } = {}) => (style ? shows.filter((c) => c.band.slug === "alfa") : shows),
  };
  const ask = async (path, { cache } = {}) => {
    const res = await handle(new Request(`https://x.test${path}`), {
      ASSETS: { fetch: async () => new Response(PAGE, { headers: { "content-type": "text/html" } }) },
      CF_VERSION_METADATA: { id: "d1" },
    }, { repository: repo, cache, now: new Date("2027-03-10T12:00:00Z") });
    const body = await res.text();
    return { res, body, d: dom(body) };
  };
  // The form lives inside <noscript>: parse its markup apart
  const form = (body) => dom(/<div id="listing"[^>]*><noscript>([\s\S]*?)<\/noscript>/.exec(body)[1]);
  const venues = (d) => [...d.querySelectorAll("#listing li.concert .place")].map((p) => p.textContent.split(" · ")[1]);

  it.each(["/", "/en"])("%s has a labelled GET form", async (path) => {
    const f = form((await ask(path)).body);
    expect(f.querySelector("form").getAttribute("method")).toBe("get");
    expect(f.querySelector("form").getAttribute("action")).toBe(path);
    expect(f.querySelector("form").classList.contains("filters")).toBe(false);
    for (const name of ["estilo", "ciudad", "from", "to", "q", "festivals"]) expect(f.querySelector(`label [name="${name}"]`)).not.toBeNull();
    expect(f.querySelector('[name="q"]').getAttribute("maxlength")).toBe("80");
    expect(f.querySelector('button[type="submit"]').textContent).toBe(path === "/" ? "Filtrar" : "Filter");
    expect(f.querySelector("[style], script")).toBeNull();
  });

  it.each([
    ["estilo=rock", ["Sala X", "Sala Y"]],
    ["ciudad=bilbao", ["Sala Y"]],
    ["from=2027-05-30&to=2027-06-10", ["Campa"]],
    ["from=2027-05-01&to=", ["Sala Y", "Campa"]],
    ["from=&to=2027-04-30", ["Sala X"]],
    ["q=beta", ["Campa"]],
    ["festivals=0", ["Sala X", "Sala Y"]],
    ["ciudad=Madrid&estilo=rock&q=sala", ["Sala X"]],
    ["estilo=&ciudad=&from=&to=&q=", ["Sala X", "Sala Y", "Campa"]],
    ["from=2027-06-01&to=2027-04-01&ciudad=Nada&fav=1", ["Sala X", "Sala Y", "Campa"]],
  ])("?%s filters on the server", async (query, expected) => {
    expect(venues((await ask(`/?${query}`)).d)).toEqual(expected);
  });

  it("preselects the current values, keeps every option and escapes q", async () => {
    const f = form((await ask("/?ciudad=madrid&estilo=rock&from=2027-04-01&to=&festivals=0")).body);
    expect(f.querySelector('[name="ciudad"] option[selected]').getAttribute("value")).toBe("Madrid");
    expect(f.querySelectorAll('[name="ciudad"] option')).toHaveLength(4);
    expect(f.querySelector('[name="estilo"] option[selected]').getAttribute("value")).toBe("rock");
    expect(f.querySelector('[name="from"]').getAttribute("value")).toBe("2027-04-01");
    expect(f.querySelector('[name="to"]').getAttribute("value")).toBe("");
    expect(f.querySelector('[name="festivals"]').hasAttribute("checked")).toBe(true);

    const { body, d } = await ask(`/?q=${encodeURIComponent('"><script>x</script>')}`);
    expect(body).not.toContain("<script>x");
    expect(form(body).querySelector('[name="q"]').getAttribute("value")).toBe('"><script>x</script>');
    expect(d.querySelector("#listing p.empty").textContent).toContain("filtros");
  });

  it("caches by the sanitized filters and never stores a text search", async () => {
    const cache = memory();
    const home = (await ask("/", { cache })).body;
    expect((await ask("/?utm=x&ciudad=&fav=1", { cache })).body).toBe(home);
    expect(cache.map.size).toBe(1);
    expect((await ask("/?ciudad=Madrid", { cache })).body).not.toBe((await ask("/?ciudad=Bilbao", { cache })).body);
    expect(cache.map.size).toBe(3);
    await ask("/?q=alfa", { cache });
    expect(cache.map.size).toBe(3);
  });
});

describe("lone date (BOLO-175): same range in the SPA and the Worker", () => {
  const options = { cities: [], styles: [], places: [], today: "2027-01-10" };
  it("completes a lone from or to", () => {
    expect(sanitizeFilters(readFilters("?from=2027-05-01&to="), options)).toMatchObject({ from: "2027-05-01", to: "9999-12-31" });
    expect(sanitizeFilters(readFilters("?from=&to=2099-05-01"), { ...options, today: "2099-01-10" })).toMatchObject({ from: "2099-01-10", to: "2099-05-01" });
    expect(sanitizeFilters(readFilters("?from=&to="), options).from).toBeUndefined();
    expect(sanitizeFilters(readFilters("?from=2027-05-01"), options).from).toBeUndefined();
  });
});
