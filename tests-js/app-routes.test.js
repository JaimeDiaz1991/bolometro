// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { setLanguage } from "../web/src/i18n.js";
import { refreshRoute, renderRoute } from "../web/src/app.js";
import { FetchError } from "../web/src/api.js";

const es = JSON.parse(readFileSync("web/src/locales/es.json", "utf-8"));
const en = JSON.parse(readFileSync("web/src/locales/en.json", "utf-8"));
const storage = { getItem: () => null, setItem() {} };
const concert = (band, city, date = "2027-03-01") => ({ date, time: "21:00", city, venue: "Sala", ticket_url: null,
  source: "https://example.org/a", checked_on: "2026-12-02", band: { slug: band.toLowerCase(), name: band } });

const STYLES = [{ slug: "punk", name: { es: "Punk", en: "Punk" } }];
const BANDS = [{ slug: "los-uno", name: "Los Uno", styles: ["punk"] }, { slug: "los-dos", name: "Los Dos", styles: ["punk"] }];

function fakeApi(overrides = {}) {
  return {
    fetchConcerts: async (q = {}) => ({ concerts: q.style ? [concert("Los Dos", "Cadiz")] : [concert("Los Uno", "Vigo"), concert("Los Dos", "Cadiz")], sources: [] }),
    fetchBand: async (slug) => {
      if (slug !== "los-uno") throw new FetchError("nf", "notfound", 404);
      return { slug, name: "Los Uno", concerts: [concert("Los Uno", "Vigo")], sources: [],
        related: [{ slug: "los-dos", name: "Los Dos", styles: ["punk"] }] };
    },
    fetchStyles: async () => ({ styles: STYLES }),
    fetchBands: async () => ({ bands: BANDS }),
    ...overrides,
  };
}

let listing, extras;
beforeEach(() => {
  setLanguage("es", { storage });
  history.replaceState(null, "", "/");
  document.head.innerHTML = "";
  document.body.innerHTML = '<h1><span data-i18n="heading">x</span></h1><div id="listing"></div><nav id="extras"></nav>';
  listing = document.getElementById("listing");
  extras = document.getElementById("extras");
});

describe("renderRoute", () => {
  it("home: all concerts plus links to bands and styles", async () => {
    await renderRoute({ listing, extras }, { name: "home" }, fakeApi());
    expect(listing.textContent).toContain("Vigo");
    expect(listing.textContent).toContain("Cadiz");
    const hrefs = [...extras.querySelectorAll("a[data-link]")].map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(expect.arrayContaining(["/bands/los-uno", "/bands/los-dos", "/styles/punk"]));
    expect(document.title).toBe(es.pageTitle);
  });

  it("band: its concerts, related links and name in title and h1", async () => {
    await renderRoute({ listing, extras }, { name: "band", slug: "los-uno" }, fakeApi());
    expect(listing.textContent).toContain("Vigo");
    expect(listing.textContent).not.toContain("Cadiz");
    expect(extras.querySelector('a[href="/bands/los-dos"]').textContent).toBe("Los Dos");
    expect(document.title).toContain("Los Uno");
    expect(document.querySelector("h1 span").textContent).toBe(es.bandHeading.replace("{{band}}", "Los Uno"));
  });

  it("style: filters by style and shows the style name in the current language", async () => {
    await renderRoute({ listing, extras }, { name: "style", slug: "punk" }, fakeApi());
    expect(listing.textContent).toContain("Cadiz");
    expect(listing.textContent).not.toContain("Vigo");
    expect(document.title).toContain("Punk");
  });

  it("unknown band or style: 404 view with a link home", async () => {
    await renderRoute({ listing, extras }, { name: "band", slug: "nada" }, fakeApi());
    expect(document.title).toBe(es.notFoundTitle);
    expect(listing.querySelector('a[data-link][href="/"]')).toBeTruthy();
    await renderRoute({ listing, extras }, { name: "style", slug: "nada" }, fakeApi());
    expect(listing.querySelector('a[data-link][href="/"]')).toBeTruthy();
    await renderRoute({ listing, extras }, { name: "notfound" }, fakeApi());
    expect(document.title).toBe(es.notFoundTitle);
  });

  it("an old slow load does not overwrite the newer one", async () => {
    let release;
    const slow = fakeApi({ fetchBand: () => new Promise((r) => { release = () => r({ slug: "los-uno", name: "Los Uno", concerts: [concert("Los Uno", "Lenta")], sources: [], related: [] }); }) });
    const first = renderRoute({ listing, extras }, { name: "band", slug: "los-uno" }, slow);
    await renderRoute({ listing, extras }, { name: "home" }, fakeApi());
    release();
    await first;
    expect(listing.textContent).not.toContain("Lenta");
    expect(listing.textContent).toContain("Vigo");
    expect(document.title).toBe(es.pageTitle);
  });

  it("unknown band never paints the empty listing first", async () => {
    const seen = [];
    const observer = new MutationObserver(() => seen.push(listing.textContent));
    observer.observe(listing, { childList: true, subtree: true, characterData: true });
    await renderRoute({ listing, extras }, { name: "band", slug: "nada" }, fakeApi());
    await Promise.resolve();
    observer.disconnect();
    expect(listing.querySelector('a[data-link][href="/"]')).toBeTruthy();
    expect(listing.querySelector(".empty")?.textContent).toBe(es.notFoundText);
    expect(seen.join("|")).not.toContain(es.noConcerts);
  });

  it("two consecutive renders: only the last one paints, head and extras included", async () => {
    let releaseFirst;
    const api = fakeApi({ fetchBand: () => new Promise((r) => { releaseFirst = () => r({ slug: "los-uno", name: "Los Uno", concerts: [concert("Los Uno", "Lenta")], sources: [], related: [{ slug: "x", name: "Rel Vieja" }] }); }) });
    const first = renderRoute({ listing, extras }, { name: "band", slug: "los-uno" }, api);
    const second = renderRoute({ listing, extras }, { name: "style", slug: "punk" }, fakeApi());
    await second;
    releaseFirst();
    await first;
    expect(listing.textContent).toContain("Cadiz");
    expect(listing.textContent).not.toContain("Lenta");
    expect(extras.textContent).not.toContain("Rel Vieja");
    expect(document.title).toContain("Punk");
  });

  it("changing language during the load keeps the band name in the title", async () => {
    let release;
    const api = fakeApi({ fetchBand: () => new Promise((r) => { release = () => r({ slug: "los-uno", name: "Los Uno", concerts: [concert("Los Uno", "Vigo")], sources: [], related: [] }); }) });
    const pending = renderRoute({ listing, extras }, { name: "band", slug: "los-uno" }, api);
    setLanguage("en", { storage });
    refreshRoute({ listing, extras });
    release();
    await pending;
    expect(document.title).toBe(en.bandTitle.replace("{{band}}", "Los Uno"));
    expect(document.querySelector("h1 span").textContent).toBe(en.bandHeading.replace("{{band}}", "Los Uno"));
  });
});
