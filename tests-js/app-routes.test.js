// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { setLanguage, t } from "../web/src/i18n.js";
import { refreshRoute, renderRoute } from "../web/src/app.js";
import { FetchError } from "../web/src/api.js";
import * as favModule from "../web/src/favorites.js";

const es = JSON.parse(readFileSync("web/src/locales/es.json", "utf-8"));
const en = JSON.parse(readFileSync("web/src/locales/en.json", "utf-8"));
const storage = { getItem: () => null, setItem() {} };
const concert = (band, city, date = "2027-03-01") => ({ date, time: "21:00", city, venue: "Sala", ticket_url: null,
  source: "https://example.org/a", checked_on: "2026-12-02", band: { slug: band.toLowerCase().replace(" ", "-"), name: band } });

const STYLES = [{ slug: "rock", name: { es: "Rock", en: "Rock" } }, { slug: "punk", name: { es: "Punk", en: "Punk" }, parent: "rock" },
  { slug: "pop", name: { es: "Pop", en: "Pop" } }];
const BANDS = [{ slug: "los-uno", name: "Los Uno", styles: { primary: "pop", secondary: [] } },
  { slug: "los-dos", name: "Los Dos", styles: { primary: "punk", secondary: [] } }];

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

describe("concert route", () => {
  const detail = { ...concert("Los Uno", "Vigo"), slug: "los-uno-vigo-sala-2027-03-01" };
  const api = (over = {}) => fakeApi({ fetchConcert: async (slug) => {
    if (slug !== detail.slug) throw new FetchError("nf", "notfound", 404);
    return detail;
  }, ...over });

  it("paints the concert, the link to the band, title and h1", async () => {
    await renderRoute({ listing, extras }, { name: "concert", slug: detail.slug }, api());
    expect(listing.textContent).toContain("Vigo");
    expect(listing.textContent).toContain("Sala");
    expect(listing.querySelector("a.concert-link")).toBeNull();
    expect(extras.querySelector('a[data-link][href="/bands/los-uno"]')).not.toBeNull();
    expect(document.title).toContain("Los Uno");
    expect(document.querySelector("h1 span").textContent).toContain("Vigo");
  });

  it("unknown slug: 404 view", async () => {
    await renderRoute({ listing, extras }, { name: "concert", slug: "nada" }, api());
    expect(listing.textContent).toContain(es.concertNotFoundText);
    expect(document.title).toBe(es.notFoundTitle);
  });
});

describe("renderRoute", () => {
  it("home: all concerts plus links to bands", async () => {
    await renderRoute({ listing, extras }, { name: "home" }, fakeApi());
    expect(listing.textContent).toContain("Vigo");
    expect(listing.textContent).toContain("Cadiz");
    const hrefs = [...extras.querySelectorAll("a[data-link]")].map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(expect.arrayContaining(["/bands/los-uno", "/bands/los-dos"]));
    expect(document.title).toBe(es.pageTitle);
  });

  it("home and band: no separate styles block (BOLO-68)", async () => {
    for (const route of [{ name: "home" }, { name: "band", slug: "los-uno" }]) {
      await renderRoute({ listing, extras }, route, fakeApi());
      const outside = [...extras.querySelectorAll('a[href^="/styles/"]')].filter((a) => !a.closest(".band-styles"));
      expect(outside).toEqual([]);
      expect([...extras.querySelectorAll("h2")].map((h) => h.textContent)).not.toContain("Estilos");
    }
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

  it("style: lists the bands of the style (including sub-styles) as links", async () => {
    await renderRoute({ listing, extras }, { name: "style", slug: "rock" }, fakeApi());
    const hrefs = [...extras.querySelectorAll("a[data-link]")].map((a) => a.getAttribute("href"));
    expect(hrefs).toContain("/bands/los-dos");
    expect(hrefs).not.toContain("/bands/los-uno");
  });

  it("style: links to parent and sub-styles, not to unrelated styles", async () => {
    await renderRoute({ listing, extras }, { name: "style", slug: "punk" }, fakeApi());
    let hrefs = [...extras.querySelectorAll("a[data-link]")].map((a) => a.getAttribute("href"));
    expect(hrefs).toContain("/styles/rock");
    expect(hrefs).not.toContain("/styles/pop");
    await renderRoute({ listing, extras }, { name: "style", slug: "rock" }, fakeApi());
    hrefs = [...extras.querySelectorAll("a[data-link]")].map((a) => a.getAttribute("href"));
    expect(hrefs).toContain("/styles/punk");
    expect(hrefs).not.toContain("/styles/pop");
    expect(extras.textContent).toContain(es.subStyles);
  });

  it("style: if the bands list fails, the concerts are still shown", async () => {
    await renderRoute({ listing, extras }, { name: "style", slug: "punk" }, fakeApi({ fetchBands: async () => { throw new Error("x"); } }));
    expect(listing.textContent).toContain("Cadiz");
    expect(extras.querySelector('a[href^="/bands/"]')).toBeNull();
  });

  it("style without concerts: its own empty message", async () => {
    await renderRoute({ listing, extras }, { name: "style", slug: "pop" }, fakeApi({ fetchConcerts: async () => ({ concerts: [], sources: [] }) }));
    expect(listing.textContent).toContain(es.noConcertsStyleOnly);
  });

  it("band: related bands show their styles as links to /styles/:slug", async () => {
    await renderRoute({ listing, extras }, { name: "band", slug: "los-uno" }, fakeApi());
    const a = extras.querySelector('.band-styles a[href="/styles/punk"]');
    expect(a.textContent).toBe("Punk");
    expect(a.hasAttribute("data-link")).toBe(true);
  });

  it("language change: style names in English", async () => {
    await renderRoute({ listing, extras }, { name: "band", slug: "los-uno" }, fakeApi({ fetchStyles: async () => ({ styles: [{ slug: "punk", name: { es: "Punk", en: "Punk-EN" } }] }) }));
    setLanguage("en", { storage });
    refreshRoute({ listing, extras });
    expect(extras.querySelector('.band-styles a[href="/en/styles/punk"]').textContent).toBe("Punk-EN");
    expect(extras.textContent).toContain(en.relatedBands);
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
    expect(listing.querySelector(".empty")?.textContent).toBe(es.bandNotFoundText);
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

describe("home directory and style filter", () => {
  const listed = () => [...extras.querySelectorAll(".directory li a")].map((a) => a.getAttribute("href"));
  const choose = (value) => {
    const select = listing.querySelector("#filter-style");
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const tick = () => new Promise((r) => setTimeout(r, 0));

  it("paints a directory of all bands with their styles and a band link in each concert", async () => {
    await renderRoute({ listing, extras }, { name: "home" }, fakeApi());
    expect(listed()).toEqual(["/bands/los-uno", "/bands/los-dos"]);
    expect(extras.querySelector(".directory").textContent).toContain("Punk");
    expect(listing.querySelector('.featured a[data-link][href="/bands/los-uno"]')).toBeTruthy();
  });

  it("?estilo=punk asks the API with the style and lists only its bands", async () => {
    history.replaceState(null, "", "/?estilo=punk");
    const calls = [];
    const api = fakeApi({ fetchConcerts: async (q = {}) => { calls.push(q); return { concerts: [concert("Los Dos", "Cadiz")], sources: [] }; } });
    await renderRoute({ listing, extras }, { name: "home" }, api);
    expect(calls).toContainEqual({ style: "punk" });
    expect(listed()).toEqual(["/bands/los-dos"]);
    expect(listing.querySelector("#filter-style").value).toBe("punk");
  });

  it("a descendant style is included by its ancestor", async () => {
    history.replaceState(null, "", "/?estilo=rock");
    await renderRoute({ listing, extras }, { name: "home" }, fakeApi());
    expect(listed()).toEqual(["/bands/los-dos"]);
  });

  it("an unknown style is ignored", async () => {
    history.replaceState(null, "", "/?estilo=zzz");
    const calls = [];
    const api = fakeApi({ fetchConcerts: async (q = {}) => { calls.push(q); return { concerts: [concert("Los Uno", "Vigo")], sources: [] }; } });
    await renderRoute({ listing, extras }, { name: "home" }, api);
    expect(calls.every((q) => !q.style)).toBe(true);
    expect(listed()).toHaveLength(2);
  });

  it("changing the style reloads, updates the URL, directory and keeps focus", async () => {
    document.body.append(listing);
    await renderRoute({ listing, extras }, { name: "home" }, fakeApi());
    choose("punk");
    await tick();
    await tick();
    expect(location.search).toBe("?estilo=punk");
    expect(listed()).toEqual(["/bands/los-dos"]);
    expect(listing.querySelector("ul#concerts").textContent).not.toContain("Vigo");
    expect(listing.querySelector("#filter-city").options.length).toBeGreaterThan(2); // options from the full list
    expect(document.activeElement.id).toBe("filter-style");
  });

  it("a failed style change keeps the last listing with a notice", async () => {
    let fail = false;
    const base = fakeApi();
    const api = { ...base, fetchConcerts: async (q = {}) => { if (fail && q.style) throw new FetchError("x", "server", 500); return base.fetchConcerts(q); } };
    await renderRoute({ listing, extras }, { name: "home" }, api);
    fail = true;
    choose("punk");
    await tick();
    await tick();
    expect(listing.textContent).toContain("Vigo");
    expect(listing.querySelector(".stale")).toBeTruthy();
  });
});

describe("favorites route", () => {
  const { favorites } = favModule;
  const containers = () => {
    document.body.innerHTML = '<h1><span data-i18n="heading">x</span></h1><div id="listing"></div><nav id="extras"></nav>';
    return { listing: document.getElementById("listing"), extras: document.getElementById("extras") };
  };
  beforeEach(() => {
    setLanguage("es", { storage });
    localStorage.clear();
    favorites.list().forEach((s) => favorites.remove(s));
  });

  it("empty state explains and suggests bands with a heart", async () => {
    const c = containers();
    await renderRoute(c, { name: "favorites" }, fakeApi());
    expect(c.listing.textContent).toContain(es.favoritesEmpty);
    expect(c.listing.querySelectorAll(".directory li button.fav")).toHaveLength(2);
    expect(document.title).toBe(es.favoritesTitle);
  });

  it("lists favorite bands and only their concerts, and removes one on unfavorite", async () => {
    favorites.add("los-uno");
    const c = containers();
    await renderRoute(c, { name: "favorites" }, fakeApi());
    expect(c.listing.querySelectorAll(".favorite-bands li")).toHaveLength(1);
    expect(c.listing.querySelectorAll("ul#concerts > li")).toHaveLength(1);
    expect(c.listing.querySelector(".filter-fav")).toBeNull();
    c.listing.querySelector(".favorite-bands button.fav").click();
    expect(c.listing.textContent).toContain(es.favoritesEmpty);
  });

  it("prunes orphan slugs when the bands loaded, but not when they failed", async () => {
    favorites.add("los-uno");
    favorites.add("gone");
    await renderRoute(containers(), { name: "favorites" }, fakeApi({ fetchBands: async () => { throw new FetchError("x", "server", 500); } }));
    expect(favorites.list()).toEqual(["los-uno", "gone"]);
    await renderRoute(containers(), { name: "favorites" }, fakeApi());
    expect(favorites.list()).toEqual(["los-uno"]);
  });

  it("shows an error with retry when concerts fail", async () => {
    const c = containers();
    await renderRoute(c, { name: "favorites" }, fakeApi({ fetchConcerts: async () => { throw new FetchError("x", "server", 500); } }));
    expect(c.listing.querySelector("button.retry")).not.toBeNull();
  });

  it("home offers an only-favorites filter that filters by band", async () => {
    favorites.add("los-dos");
    const c = containers();
    await renderRoute(c, { name: "home" }, fakeApi());
    const toggle = c.listing.querySelector("#filter-fav");
    expect(toggle.disabled).toBe(false);
    toggle.click();
    expect(c.listing.querySelectorAll("ul#concerts > li")).toHaveLength(1);
    expect(c.listing.querySelector("#filter-fav").getAttribute("aria-pressed")).toBe("true");
    expect(location.search).toContain("fav=1");
    history.replaceState(null, "", "/");
  });

  it("the filter is disabled without favorites", async () => {
    const c = containers();
    await renderRoute(c, { name: "home" }, fakeApi());
    expect(c.listing.querySelector("#filter-fav").disabled).toBe(true);
  });

  it("the filter reacts to adding and removing favorites without re-rendering", async () => {
    const c = containers();
    await renderRoute(c, { name: "home" }, fakeApi());
    document.body.append(c.listing);
    const toggle = c.listing.querySelector("#filter-fav");
    expect(toggle.textContent).toBe(t("onlyFavorites"));
    expect(toggle.getAttribute("title")).toBeNull();
    const hint = c.listing.querySelector("#" + toggle.getAttribute("aria-describedby"));
    expect(hint.textContent).toBe(t("noFavoritesFilter"));
    favorites.add("los-dos");
    expect(toggle.disabled).toBe(false);
    expect(toggle.hasAttribute("aria-describedby")).toBe(false);
    favorites.remove("los-dos");
    expect(toggle.disabled).toBe(true);
    expect(toggle.getAttribute("aria-describedby")).toBe(hint.id);
    expect(hint.hidden).toBe(true);
    c.listing.remove();
  });
});
