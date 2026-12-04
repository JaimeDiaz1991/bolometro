// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setLanguage } from "../web/src/i18n.js";
import { renderRoute } from "../web/src/app.js";
import { favorites, KEY } from "../web/src/favorites.js";
import es from "../web/src/locales/es.json";

const storage = { getItem: () => null, setItem() {} };
const concert = (slug, date = "2099-03-01") => ({ date, time: "21:00", city: "Vigo", venue: "Sala", ticket_url: null,
  source: "https://example.org/a", checked_on: "2026-12-02", band: { slug, name: slug } });
const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms));

// Fake API that records the calls; `known` are the slugs that exist
function fakeApi(known = ["uno", "dos"]) {
  return {
    fetchBands: vi.fn(async (q = {}) => q.ids
      ? { bands: q.ids.filter((s) => known.includes(s)).map((slug) => ({ slug, name: slug, nextConcert: null })), notFound: q.ids.filter((s) => !known.includes(s)) }
      : { bands: known.map((slug) => ({ slug, name: slug })) }),
    fetchConcerts: vi.fn(async (q = {}) => q.bandIds
      ? { concerts: q.bandIds.filter((s) => known.includes(s)).map((s) => concert(s)), notFound: q.bandIds.filter((s) => !known.includes(s)) }
      : { concerts: known.map((s) => concert(s)) }),
    fetchStyles: vi.fn(async () => ({ styles: [] })),
  };
}

let c;
beforeEach(() => {
  setLanguage("es", { storage });
  localStorage.clear();
  favorites.list().forEach((s) => favorites.remove(s));
  history.replaceState(null, "", "/");
  document.head.innerHTML = "";
  document.body.innerHTML = '<h1><span data-i18n="heading">x</span></h1><div id="listing"></div><nav id="extras"></nav>';
  c = { listing: document.getElementById("listing"), extras: document.getElementById("extras") };
});

describe("favorites page and API", () => {
  it("asks only for the saved bands and never for the global concerts", async () => {
    favorites.add("uno");
    const api = fakeApi();
    await renderRoute(c, { name: "favorites" }, api);
    expect(api.fetchBands).toHaveBeenCalledWith({ ids: ["uno"] });
    expect(api.fetchConcerts).toHaveBeenCalledTimes(1);
    expect(api.fetchConcerts).toHaveBeenCalledWith({ bandIds: ["uno"] });
  });

  it("removes notFound slugs from localStorage", async () => {
    favorites.add("uno");
    favorites.add("fantasma");
    await renderRoute(c, { name: "favorites" }, fakeApi());
    expect(favorites.list()).toEqual(["uno"]);
    expect(JSON.parse(localStorage.getItem(KEY)).slugs).toEqual(["uno"]);
  });

  it("another tab adding a favorite triggers a new request", async () => {
    favorites.add("uno");
    const api = fakeApi();
    await renderRoute(c, { name: "favorites" }, api);
    localStorage.setItem(KEY, JSON.stringify({ v: 1, slugs: ["uno", "dos"] }));
    window.dispatchEvent(Object.assign(new Event("storage"), { key: KEY }));
    await wait();
    expect(api.fetchBands).toHaveBeenLastCalledWith({ ids: ["uno", "dos"] });
    expect(c.listing.querySelectorAll(".favorite-bands li")).toHaveLength(2);
  });

  it("removing a favorite repaints without network", async () => {
    favorites.add("uno");
    favorites.add("dos");
    const api = fakeApi();
    await renderRoute(c, { name: "favorites" }, api);
    favorites.remove("dos");
    await wait();
    expect(api.fetchBands).toHaveBeenCalledTimes(1);
    expect(c.listing.querySelectorAll(".favorite-bands li")).toHaveLength(1);
  });

  it("an old response does not paint over a newer one", async () => {
    favorites.add("uno");
    const api = fakeApi();
    let release;
    const slow = new Promise((r) => { release = r; });
    api.fetchBands = vi.fn(async (q) => { if (q.ids.length === 1) await slow; return { bands: q.ids.map((slug) => ({ slug, name: slug })), notFound: [] }; });
    const first = renderRoute(c, { name: "favorites" }, api);
    favorites.add("dos");
    await renderRoute(c, { name: "favorites" }, api);
    release();
    await first;
    expect(c.listing.querySelectorAll(".favorite-bands li")).toHaveLength(2);
  });

  it("keeps the favorites when the request fails", async () => {
    favorites.add("uno");
    const api = fakeApi();
    api.fetchBands = vi.fn(async () => { throw Object.assign(new Error("x"), { kind: "offline" }); });
    await renderRoute(c, { name: "favorites" }, api);
    expect(c.listing.querySelector("button.retry")).not.toBeNull();
    expect(favorites.list()).toEqual(["uno"]);
  });
});

describe("only-saved filter on the home", () => {
  it("?fav=1 asks the API with bandIds and shows only those concerts", async () => {
    favorites.add("dos");
    history.replaceState(null, "", "/?fav=1");
    const api = fakeApi();
    await renderRoute(c, { name: "home" }, api);
    expect(api.fetchConcerts).toHaveBeenCalledWith({ bandIds: ["dos"] });
    expect(c.listing.querySelectorAll("ul#concerts > li")).toHaveLength(1);
  });

  it("without favorites it makes no request and shows the empty text", async () => {
    history.replaceState(null, "", "/?fav=1");
    const api = fakeApi();
    await renderRoute(c, { name: "home" }, api);
    expect(api.fetchConcerts).not.toHaveBeenCalled();
    expect(c.listing.textContent).toContain(es.noFavoritesFilter);
  });

  it("saved bands without concerts show their own empty text", async () => {
    favorites.add("dos");
    history.replaceState(null, "", "/?fav=1");
    const api = fakeApi([]);
    api.fetchConcerts = vi.fn(async () => ({ concerts: [], notFound: [] }));
    await renderRoute(c, { name: "home" }, api);
    expect(c.listing.textContent).toContain(es.noConcertsFavorites);
  });
});
