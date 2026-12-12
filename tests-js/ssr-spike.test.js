import { Window } from "happy-dom";
import { describe, expect, it } from "vitest";
import { createRepository } from "../worker/repository.js";
import { init as initCalendar } from "../spikes/ssr/islands/calendar.js";
import { init as initFavorites } from "../spikes/ssr/islands/favorites.js";
import { init as initFilters } from "../spikes/ssr/islands/filters.js";
import { createHandler } from "../spikes/ssr/worker.js";
import { createFavoritesStore } from "../web/src/favorites-store.js";

const concert = (date, city, extra = {}) => ({ date, city, venue: "Sala", time: null, source: "https://example.com", checked_on: "2026-12-01", ...extra });
const repository = createRepository({
  bands: [{
    slug: "grupo", name: `Grupo <script>alert("x")</script>`, styles: { primary: "punk" },
    concerts: [concert("2027-01-10", "Madrid", { venue: `"><img src=x>`, ticket_url: "javascript:alert(1)" }), concert("2027-02-05", "Bilbao", { ticket_url: "https://example.com/e" })],
  }],
  styles: [{ slug: "rock", name: { es: "Rock" } }, { slug: "punk", parent: "rock", name: { es: "Punk" } }],
  coords: {},
});
const fakeCache = () => {
  const map = new Map();
  return { map, match: async (r) => map.get(r.url)?.clone(), put: async (r, res) => void map.set(r.url, res) };
};
const setup = (cache = fakeCache()) => {
  const handler = createHandler({ repository, cache: () => cache, now: () => new Date("2026-12-12T12:00:00Z") });
  return { cache, get: (path = "/", headers = {}) => handler(new Request(`https://x.test${path}`, { headers })) };
};
const pageDom = async () => {
  const win = new Window({ url: "https://x.test/" });
  win.document.write((await (await setup().get()).text()).replace(/<script[^>]*><\/script>/, ""));
  return win;
};

describe("SSR spike", () => {
  it("renders concerts without JS and escapes data", async () => {
    const body = await (await setup().get()).text();
    expect(body.match(/class="concert"/g)).toHaveLength(2);
    expect(body).not.toContain("<script>alert");
    expect(body).not.toContain("<img");
    expect(body).not.toContain("javascript:");
    expect(body).toContain("&lt;script&gt;alert(&quot;x&quot;)");
    expect(body).toContain('href="https://example.com/e"');
  });

  it("MISS, HIT, 304, cache bypass and unstored 404", async () => {
    const { cache, get } = setup();
    const first = await get();
    expect(first.headers.get("x-ssr-cache")).toBe("MISS");
    expect((await get()).headers.get("x-ssr-cache")).toBe("HIT");
    expect((await get("/", { "if-none-match": `W/${first.headers.get("etag")}` })).status).toBe(304);
    expect((await get("/?nocache=1")).headers.get("x-ssr-cache")).toBe("BYPASS");
    expect((await get("/nada")).status).toBe(404);
    expect(cache.map.size).toBe(1);
  });

  it("does not cache errors", async () => {
    const cache = fakeCache();
    const handler = createHandler({ repository: { dataVersion: async () => "v", listConcerts: async () => { throw new Error("boom"); }, listBands: async () => [], listStyles: async () => [] }, cache: () => cache });
    const res = await handler(new Request("https://x.test/"));
    expect(res.status).toBe(500);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(cache.map.size).toBe(0);
  });

  it("favorites island marks and persists", async () => {
    const win = await pageDom();
    const root = win.document.querySelector('[data-island="favorites"]');
    initFavorites(root, createFavoritesStore({ storage: win.localStorage, target: win }));
    const button = root.querySelector("button[data-fav]");
    button.click();
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(createFavoritesStore({ storage: win.localStorage, target: win }).isFavorite("grupo")).toBe(true);
  });

  it("filter and calendar islands hide rows and update the URL", async () => {
    const win = await pageDom();
    const doc = win.document;
    const form = doc.querySelector('[data-island="filters"]');
    initFilters(form, win);
    const visible = () => [...doc.querySelectorAll("li.concert:not([hidden])")].map((li) => li.dataset.city);
    const set = (name, value) => {
      form.elements[name].value = value;
      form.dispatchEvent(new win.Event("input"));
    };
    set("city", "Bilbao");
    expect(visible()).toEqual(["Bilbao"]);
    expect(win.location.search).toBe("?ciudad=Bilbao");
    set("city", "");
    set("style", "rock");
    expect(visible()).toHaveLength(2);
    initCalendar(doc.querySelector('[data-island="calendar"]'));
    [...doc.querySelectorAll("button")].find((b) => b.textContent === "›").click();
    doc.querySelector('button[data-day="2027-01-10"]').click();
    expect(visible()).toEqual(["Madrid"]);
    expect(win.location.search).toContain("from=2027-01-10");
  });
});
