// API multi-grupo: /api/bands, /api/bands/:slug, /api/styles y filtros de /api/concerts.
import { describe, expect, it, vi } from "vitest";
import worker, { handle } from "../worker/index.js";
import { createRepository } from "../worker/repository.js";

const BASE = "https://bolometro.example";
const NOW = new Date("2026-12-02T10:00:00Z");
const fakeEnv = () => ({ ASSETS: { fetch: vi.fn(async () => new Response("asset")) } });

const styles = [
  { slug: "rock", parent: null },
  { slug: "punk", parent: "rock" },
  { slug: "jazz", parent: null },
];
const c = (date, city, extra = {}) => ({
  date, time: null, city, venue: "V", ticket_url: "https://t.org", source: "https://s.org", checked_on: "2026-12-01", ...extra,
});
const bands = [
  { slug: "zeta", name: "Zeta", styles: { primary: "punk" }, updated_on: "2026-12-01",
    sources: ["https://z.org", "http://z.org"],
    concerts: [c("2026-12-01", "Pasado"), c("2026-12-10", "M\u00e1laga", { time: "21:00" }), c("2026-12-05", "Sevilla", { ticket_url: "http://x" })] },
  { slug: "alfa", name: "Alfa", styles: { primary: "jazz" }, updated_on: "2026-12-01", sources: [],
    concerts: [c("2026-12-10", "Malaga", { time: "20:00" }), c("2026-12-10", "Madrid")] },
];
const repository = createRepository({ bands, styles });
const get = async (path, init) => {
  const env = fakeEnv();
  const res = await handle(new Request(BASE + path, init), env, { now: NOW, repository });
  expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  return res;
};
// Same bands, but alfa lists punk as secondary: enough affinity for "related" (min score 2)
const relatedRepository = createRepository({
  styles,
  bands: bands.map((b) => (b.slug === "alfa" ? { ...b, styles: { primary: "jazz", secondary: ["punk"] } } : b)),
});
const getRelated = async (path) => {
  const env = fakeEnv();
  return handle(new Request(BASE + path), env, { now: NOW, repository: relatedRepository });
};
const cities = async (q) => (await (await get(`/api/concerts${q}`)).json()).concerts.map((x) => x.city);

describe("notes en la API", () => {
  it("/api/bands/:slug devuelve notes del concierto", async () => {
    const repo = createRepository({
      styles,
      bands: [{ slug: "gin", name: "Gin", styles: { primary: "punk" }, updated_on: "2026-12-01", sources: [],
        concerts: [c("2026-12-10", "Santiago", { notes: "Fecha reprogramada" }), c("2026-12-11", "Vigo")] }],
    });
    const res = await handle(new Request(`${BASE}/api/bands/gin`), fakeEnv(), { now: NOW, repository: repo });
    const body = await res.json();
    expect(body.concerts.map((x) => x.notes)).toEqual(["Fecha reprogramada", null]);
  });
});

describe("perfil de grupo en la API", () => {
  const mk = (extra) => createRepository({ styles, bands: [{ slug: "gin", name: "Gin", styles: { primary: "punk" }, updated_on: "2026-12-01", sources: [], concerts: [], ...extra }] });
  const one = (repo, headers) => handle(new Request(`${BASE}/api/bands/gin`, { headers }), fakeEnv(), { now: NOW, repository: repo });

  it("valores por defecto cuando no hay datos", async () => {
    const body = await (await one(mk({}))).json();
    expect(body).toMatchObject({ website: null, social: {}, bio: null });
  });

  it("expone web, redes validas y bio; descarta lo invalido", async () => {
    const body = await (await one(mk({ website: "https://gin.example", social: { spotify: "https://open.spotify.com/a", instagram: "https://evil.org/x" }, bio: { es: "Hola" } }))).json();
    expect(body.website).toBe("https://gin.example");
    expect(body.social).toEqual({ spotify: "https://open.spotify.com/a" });
    expect(body.bio).toEqual({ es: "Hola" });
  });

  it("sigue respondiendo 304 con If-None-Match", async () => {
    const repo = mk({ bio: { en: "Hi" } });
    const first = await one(repo);
    const second = await one(repo, { "if-none-match": first.headers.get("etag") });
    expect(second.status).toBe(304);
  });
});

describe("/api/concerts filters", () => {
  it("all bands sorted by date, time (null last), city, with band", async () => {
    const body = await (await get("/api/concerts")).json();
    expect(body.concerts.map((x) => x.city)).toEqual(["Sevilla", "Malaga", "M\u00e1laga", "Madrid"]);
    expect(body.concerts[0].band).toEqual({ slug: "zeta", name: "Zeta" });
    expect(body.artist).toBeNull();
  });
  it("band keeps artist and sources", async () => {
    const body = await (await get("/api/concerts?band=zeta")).json();
    expect(body.artist).toBe("Zeta");
    expect(body.sources).toEqual(["https://z.org"]);
    expect(body.concerts).toHaveLength(2);
    expect(body.concerts[0].ticket_url).toBeNull();
  });
  it("style includes descendants; unknown style is empty 200", async () => {
    expect(await cities("?style=rock")).toEqual(["Sevilla", "M\u00e1laga"]);
    const res = await get("/api/concerts?style=nada");
    expect(res.status).toBe(200);
    expect((await res.json()).concerts).toEqual([]);
  });
  it("city ignores case and accents, exact match", async () => {
    expect(await cities("?city=MALAGA")).toEqual(["Malaga", "M\u00e1laga"]);
    expect(await cities("?city=mala")).toEqual([]);
  });
  it("from is clamped to today, to is inclusive, combined", async () => {
    expect(await cities("?from=2000-01-01")).toHaveLength(4);
    expect(await cities("?from=2026-12-06")).toEqual(["Malaga", "M\u00e1laga", "Madrid"]);
    expect(await cities("?to=2026-12-05")).toEqual(["Sevilla"]);
    expect(await cities("?band=alfa&city=madrid&to=2026-12-10")).toEqual(["Madrid"]);
  });
  it.each(["?from=2026-13-01", "?to=hoy", "?from=2026-02-30"])("%s => 400", async (q) => {
    const res = await get(`/api/concerts${q}`);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Invalid date" });
  });
});

describe("/api/bands, /api/bands/:slug, /api/styles", () => {
  it("lists bands by name", async () => {
    const res = await get("/api/bands");
    expect(res.headers.get("cache-control")).toBe("public, max-age=60, s-maxage=600, stale-while-revalidate=86400");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect((await res.json()).bands).toEqual([
      { slug: "alfa", name: "Alfa", styles: { primary: "jazz" } },
      { slug: "zeta", name: "Zeta", styles: { primary: "punk" } },
    ]);
  });
  it("band detail: upcoming sanitized concerts, https sources, related", async () => {
    const body = await (await getRelated("/api/bands/zeta")).json();
    expect(Object.keys(body).sort()).toEqual(["bio", "concerts", "name", "related", "slug", "social", "sources", "styles", "updated_on", "website"]);
    expect(body.sources).toEqual(["https://z.org"]);
    expect(body.concerts.map((x) => x.city)).toEqual(["Sevilla", "M\u00e1laga"]);
    expect(body.concerts[0].ticket_url).toBeNull();
    // both play Malaga the same day: city bonus
    expect(body.related).toEqual([{ slug: "alfa", name: "Alfa", styles: { primary: "jazz", secondary: ["punk"] } }]);
  });
  it("related: forma, cabeceras y orden", async () => {
    const res = await getRelated("/api/bands/zeta/related");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("cache-control")).toBe("public, max-age=60, s-maxage=600, stale-while-revalidate=86400");
    expect(await res.json()).toEqual({
      slug: "zeta",
      related: [{ slug: "alfa", name: "Alfa", styles: { primary: "jazz", secondary: ["punk"] }, score: 3, reasons: ["primary_in_secondary", "same_city:M\u00e1laga"] }],
    });
  });
  it("related: HEAD sin cuerpo, POST 405, subruta 404, desconocido 404", async () => {
    const head = await get("/api/bands/zeta/related", { method: "HEAD" });
    expect(head.status).toBe(200);
    expect(await head.text()).toBe("");
    const post = await get("/api/bands/zeta/related", { method: "POST", body: "{}" });
    expect(post.status).toBe(405);
    expect(post.headers.get("allow")).toBe("GET, HEAD");
    for (const p of ["/api/bands/zeta/related/x", "/api/bands/nope/related", "/api/bands/%E0%A4%A/related"]) {
      const res = await get(p);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "Not found" });
    }
  });
  it("styles", async () => {
    // concerts: futuros (hoy 2026-12-02), el padre suma los hijos, 0 si no hay
    expect((await (await get("/api/styles")).json()).styles).toEqual([
      { slug: "rock", parent: null, concerts: 2 },
      { slug: "punk", parent: "rock", concerts: 2 },
      { slug: "jazz", parent: null, concerts: 2 },
    ]);
  });
  it("styles: sin conciertos da 0 y los pasados no cuentan", async () => {
    const repo = createRepository({
      styles: [...styles, { slug: "blues", parent: null }],
      bands: [{ ...bands[0], concerts: [c("2026-12-01", "Pasado")] }],
    });
    const res = await handle(new Request(`${BASE}/api/styles`), fakeEnv(), { now: NOW, repository: repo });
    const counts = Object.fromEntries((await res.json()).styles.map((s) => [s.slug, s.concerts]));
    expect(counts).toEqual({ rock: 0, punk: 0, jazz: 0, blues: 0 });
  });
  it.each(["/api/bands/nope", "/api/bands/", "/api/bands/a/b", "/api/bands/%E0%A4%A", "/api/styles/x", "/api/otra"])(
    "%s => 404 JSON", async (p) => {
      const res = await get(p);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "Not found" });
    });
  it.each(["/api/concerts", "/api/bands", "/api/bands/zeta", "/api/styles"])("POST %s => 405", async (p) => {
    const res = await get(p, { method: "POST", body: "{}" });
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("GET, HEAD");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });
  it.each(["/api/bands", "/api/bands/zeta", "/api/styles"])("HEAD %s => 200 no body", async (p) => {
    const res = await get(p, { method: "HEAD" });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("");
  });
  it("real data: itaca-band is listed and answers", async () => {
    const list = await (await worker.fetch(new Request(`${BASE}/api/bands`), fakeEnv())).json();
    expect(list.bands.map((b) => b.slug)).toContain("itaca-band");
    expect((await worker.fetch(new Request(`${BASE}/api/bands/itaca-band`), fakeEnv())).status).toBe(200);
  });
});
