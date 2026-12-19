// @vitest-environment happy-dom
// BOLO-190: /rumores (route, view, filters, band block, Worker, sitemap).
import { beforeEach, describe, expect, it } from "vitest";
import { setLanguage } from "../web/src/i18n.js";
import { parseRoute } from "../web/src/router.js";
import { renderRoute } from "../web/src/app.js";
import { paintRumors, renderBandRumors, splitRumors, filterRumors } from "../web/src/rumors-view.js";
import { pageMeta, buildSitemap } from "../worker/seo.js";
import { handle } from "../worker/index.js";

const storage = { getItem: () => null, setItem() {} };
const rumor = (id, over = {}) => ({
  id, kind: "tour", band: "los-uno", title: { es: `Titular ${id}`, en: `Title ${id}` }, summary: { es: "Resumen", en: "Summary" },
  reliability: "media", status: "rumor", first_seen: "2026-12-01", checked_on: "2026-12-05", expires_on: "2027-02-01", cities: [],
  sources: [{ url: "https://medio.example/a", outlet: "Medio A", published_on: "2026-12-01" }], confirmed_concert: null, ...over,
});
const RUMORS = [
  rumor("a-gira", { first_seen: "2026-12-02" }),
  rumor("b-disco", { kind: "album", reliability: "rumor", first_seen: "2026-12-04" }),
  rumor("c-conf", { status: "confirmed", confirmed_concert: "los-uno-vigo-sala-2027-03-01" }),
  rumor("d-viejo", { status: "expired" }),
];
const names = new Map([["los-uno", "Los Uno"]]);

beforeEach(() => {
  setLanguage("es", { storage });
  document.body.innerHTML = '<h1><span data-i18n="heading">x</span></h1><div id="listing"></div><nav id="extras"></nav>';
});

describe("route", () => {
  it("/rumores and /en/rumores", () => {
    expect(parseRoute("/rumores")).toEqual({ name: "rumors" });
    expect(parseRoute("/en/rumores/")).toEqual({ name: "rumors" });
  });
});

describe("view", () => {
  it("splits active (newest first) and history", () => {
    const { active, history } = splitRumors(RUMORS);
    expect(active.map((r) => r.id)).toEqual(["b-disco", "a-gira"]);
    expect(history.map((r) => r.id).sort()).toEqual(["c-conf", "d-viejo"]);
    expect(filterRumors(active, { kind: "album" }).map((r) => r.id)).toEqual(["b-disco"]);
    expect(filterRumors(active, { reliability: "media" }).map((r) => r.id)).toEqual(["a-gira"]);
  });

  it("cards carry text labels, sources, checked date; filters work; history is folded", () => {
    const box = document.createElement("div");
    paintRumors(box, RUMORS, { bandNames: names });
    expect(box.querySelectorAll(".rumor-list")[0].children).toHaveLength(2);
    expect(box.textContent).toContain("Lo publica un medio");
    expect(box.textContent).toContain("Rumor sin confirmar");
    expect(box.textContent).toContain("Comprobado el");
    expect(box.querySelector('a[href="https://medio.example/a"]').textContent).toBe("Medio A");
    expect(box.querySelector('a[data-link][href="/bands/los-uno"]').textContent).toBe("Los Uno");
    const history = box.querySelector("details#rumors-history");
    expect(history.open).toBe(false);
    expect(history.textContent).toContain("Confirmado");
    expect(history.querySelector('a.rumor-concert[href="/conciertos/los-uno-vigo-sala-2027-03-01"]')).not.toBeNull();
    // filter by type: aria-pressed and count
    [...box.querySelectorAll(".rumor-chips")[0].querySelectorAll("button")].find((b) => b.textContent === "Disco").click();
    expect(box.querySelector("#rumors-count").textContent).toBe("1 rumor activo");
    expect(box.querySelectorAll(".rumor-list")[0].children).toHaveLength(1);
    // combined with a level that does not match
    [...box.querySelectorAll(".rumor-chips")[1].querySelectorAll("button")].find((b) => b.textContent === "Pista oficial").click();
    expect(box.querySelector("#rumors-none")).not.toBeNull();
  });

  it("no active rumors: useful empty state linking to /entradas", () => {
    const box = document.createElement("div");
    paintRumors(box, [], {});
    expect(box.querySelector('#rumors-empty a[href="/entradas"]')).not.toBeNull();
  });

  it("band block: only that band's active rumors, or nothing", () => {
    expect(renderBandRumors(RUMORS, "otro")).toBeNull();
    const block = renderBandRumors(RUMORS, "los-uno");
    expect(block.querySelector("h2").textContent).toBe("Se rumorea");
    expect(block.querySelectorAll(".rumor")).toHaveLength(2);
  });
});

describe("app", () => {
  const api = { fetchRumors: async () => ({ rumors: RUMORS }), fetchBands: async () => ({ bands: [{ slug: "los-uno", name: "Los Uno" }] }) };
  it("paints /rumores with title and keeps working if bands fail", async () => {
    const listing = document.getElementById("listing");
    await renderRoute({ listing, extras: document.getElementById("extras") }, { name: "rumors" }, { ...api, fetchBands: async () => { throw new Error("x"); } });
    expect(listing.querySelectorAll(".rumor")).toHaveLength(4);
    expect(document.title).toContain("Rumores");
  });
  it("band page shows the rumors block and survives a failing rumors API", async () => {
    const band = { fetchBand: async (slug) => ({ slug, name: "Los Uno", concerts: [], sources: [], related: [] }), fetchStyles: async () => ({ styles: [] }), fetchBands: async () => ({ bands: [] }), fetchConcerts: async () => ({ concerts: [], sources: [] }) };
    const listing = document.getElementById("listing");
    await renderRoute({ listing, extras: document.getElementById("extras") }, { name: "band", slug: "los-uno" }, { ...band, ...api });
    expect(listing.querySelector("#se-rumorea")).not.toBeNull();
    const l2 = document.createElement("div");
    await renderRoute({ listing: l2, extras: document.getElementById("extras") }, { name: "band", slug: "los-uno" }, { ...band, fetchRumors: async () => { throw new Error("x"); } });
    expect(l2.querySelector("#se-rumorea")).toBeNull();
    expect(l2.textContent).toContain("Los Uno");
  });
});

describe("worker", () => {
  it("indexable meta without noindex, English too, in the sitemap", () => {
    expect(pageMeta({ route: "rumors", lang: "es" }).noindex).toBeUndefined();
    expect(pageMeta({ route: "rumors", lang: "en" }).url).toMatch(/\/en\/rumores$/);
    expect(pageMeta({ route: "rumors", lang: "en" }).title).toContain("Rumours");
    expect(buildSitemap({ bands: [], styles: [] })).toContain("/rumores</loc>");
  });
  it("serves the SPA on /rumores and /en/rumores without Event schema", async () => {
    const html = '<!DOCTYPE html><html lang="es"><head><title>x</title><link rel="canonical" href="https://x/"></head><body></body></html>';
    const env = { ASSETS: { fetch: async () => new Response(html, { headers: { "content-type": "text/html" } }) } };
    for (const path of ["/rumores", "/en/rumores"]) {
      const res = await handle(new Request(`https://bolometro.test${path}`), env);
      expect(res.status).toBe(200);
      const body = await res.text();
      expect(body).toContain(`${path}"`);
      expect(body).not.toContain("noindex");
      expect(body).not.toContain("MusicEvent");
    }
  });
});
