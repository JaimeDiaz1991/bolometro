// @vitest-environment happy-dom
// End-to-end favorites flows (real app in happy-dom, no network or browser).
import { clickCity } from "./helpers/filter-bar.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import es from "../web/src/locales/es.json";
import { fakeStorage, mountApp, settle, unmountApp } from "./helpers/favorites-e2e.js";

let ctx;
afterEach(() => unmountApp(ctx));

const on = (b) => b.getAttribute("aria-pressed") === "true";

describe("add and remove from every source", () => {
  it("band page (band)", async () => {
    ctx = await mountApp({ path: "/bands/uno" });
    const heart = ctx.listing.querySelector(".band-card button.fav");
    expect(on(heart)).toBe(false);
    expect(heart.getAttribute("aria-label")).toBe(es.favoriteAdd.replace("{{name}}", "Uno"));
    expect(heart.textContent).toBe("♡");
    heart.click();
    expect(on(heart)).toBe(true);
    expect(heart.getAttribute("aria-label")).toBe(es.favoriteRemove.replace("{{name}}", "Uno"));
    expect(heart.textContent).toBe("♥");
    expect(ctx.toast().textContent).toContain(es.favoriteAdded.replace("{{name}}", "Uno"));
    expect(ctx.saved()).toEqual({ version: 2, bands: [{ id: "uno", addedAt: expect.any(String) }] });
    heart.click();
    expect(on(heart)).toBe(false);
    expect(ctx.toast().textContent).toContain(es.favoriteRemoved.replace("{{name}}", "Uno"));
    expect(ctx.saved().bands.map((b) => b.id)).toEqual([]);
  });

  it("concert card (concert)", async () => {
    ctx = await mountApp({ path: "/" });
    const heart = ctx.listing.querySelector("#concerts button.fav[data-slug='dos']");
    heart.click();
    expect(ctx.saved().bands.map((b) => b.id)).toEqual(["dos"]);
    expect(ctx.toast().textContent).toContain(es.favoriteAdded.replace("{{name}}", "Dos"));
  });

  it("directory / related bands (directory)", async () => {
    ctx = await mountApp({ path: "/" });
    const heart = ctx.extras.querySelector(".directory button.fav[data-slug='tres']");
    heart.click();
    expect(on(heart)).toBe(true);
    expect(ctx.saved().bands.map((b) => b.id)).toEqual(["tres"]);
  });
});

describe("undo", () => {
  it("after adding and after removing", async () => {
    ctx = await mountApp({ path: "/bands/uno" });
    const heart = ctx.listing.querySelector(".band-card button.fav");
    heart.click();
    ctx.toast().querySelector(".toast-action").click();
    expect(ctx.fav.has("uno")).toBe(false);
    expect(ctx.toast().hidden).toBe(true);
    expect(on(heart)).toBe(false);
    ctx.fav.add("uno");
    heart.click(); // quitar
    expect(ctx.fav.has("uno")).toBe(false);
    ctx.toast().querySelector(".toast-action").click();
    expect(ctx.fav.has("uno")).toBe(true);
    expect(on(heart)).toBe(true);
    expect(ctx.saved().bands.map((b) => b.id)).toEqual(["uno"]);
  });

  it("the first toast, with the storage notice, hides itself after 10 s", async () => {
    ctx = await mountApp({ path: "/bands/uno" });
    vi.useFakeTimers();
    ctx.listing.querySelector(".band-card button.fav").click();
    expect(ctx.toast().hidden).toBe(false);
    vi.advanceTimersByTime(10001);
    expect(ctx.toast().hidden).toBe(true);
  });
});

describe("sync between places", () => {
  it("the same band in several places changes at once", async () => {
    ctx = await mountApp({ path: "/" });
    const hearts = ctx.hearts("dos");
    expect(hearts.length).toBeGreaterThanOrEqual(3); // 2 conciertos + directorio
    hearts[0].click();
    expect(hearts.every(on)).toBe(true);
    hearts.at(-1).click();
    expect(hearts.every((h) => !on(h))).toBe(true);
  });
});

describe("/favorites page", () => {
  it("empty: message and suggestions with hearts", async () => {
    ctx = await mountApp({ path: "/favorites" });
    expect(ctx.listing.querySelector("#favorites-empty")).toBeTruthy();
    expect(ctx.listing.querySelectorAll(".directory li").length).toBe(3);
    ctx.listing.querySelector(".directory button.fav[data-slug='uno']").click();
    await settle();
    expect(ctx.listing.querySelector("#favorites-empty")).toBeNull();
    expect(ctx.listing.querySelectorAll(".favorite-bands li").length).toBe(1);
  });

  it("list with next concert; removing moves the focus", async () => {
    ctx = await mountApp({ path: "/favorites", storage: fakeStorage({ "bolometro.favorites.v1": JSON.stringify({ v: 1, slugs: ["dos", "uno"] }) }) });
    const items = [...ctx.listing.querySelectorAll(".favorite-bands li")];
    expect(items.map((li) => li.querySelector("a").textContent)).toEqual(["Dos", "Uno"]);
    expect(items[0].querySelector(".favorite-next").textContent).toContain("Sevilla");
    ctx.heart("dos", ctx.listing).click();
    expect(ctx.listing.querySelectorAll(".favorite-bands li").length).toBe(1);
    expect(document.activeElement.id).toBe("favorites-heading");
    ctx.heart("uno", ctx.listing).click();
    expect(ctx.listing.querySelector("#favorites-empty")).toBeTruthy();
    expect(document.activeElement.id).toBe("favorites-empty");
  });
});

describe("only-favorites filter", () => {
  it("filters, lives in the URL and combines with city", async () => {
    ctx = await mountApp({ path: "/" });
    ctx.fav.add("dos");
    await ctx.app.renderRoute({ listing: ctx.listing, extras: ctx.extras }, { name: "home" }, ctx.api);
    await settle();
    const names = () => [...ctx.listing.querySelectorAll("#concerts .band a")].map((a) => a.textContent);
    expect(names().length).toBe(3); // the first concert is featured (BOLO-109)
    ctx.listing.querySelector("#filter-fav").click();
    expect(location.search).toContain("fav=1");
    expect(names()).toEqual(["Dos", "Dos"]);
    // combined with city
    clickCity(ctx.listing, "Madrid");
    expect(names()).toEqual(["Dos"]);
    expect(location.search).toContain("fav=1");
    // removing the favorite keeps the filter on, with no results
    ctx.fav.remove("dos");
    clickCity(ctx.listing, "Madrid");
    expect(names()).toEqual([]);
  });

  it("favorites without concerts show noConcertsFavorites", async () => {
    ctx = await mountApp({ path: "/?fav=1", storage: fakeStorage({ "bolometro.favorites.v1": JSON.stringify({ v: 1, slugs: ["otro"] }) }) });
    expect(ctx.listing.querySelector("#no-concerts").hidden).toBe(false);
    expect(ctx.listing.querySelector("#no-concerts p").textContent).toBe(es.noConcertsFavorites);
  });

  it("a fav=1 URL is honoured on load", async () => {
    ctx = await mountApp({ path: "/?fav=1", storage: fakeStorage({ "bolometro.favorites.v1": JSON.stringify({ v: 1, slugs: ["tres"] }) }) });
    expect(ctx.listing.querySelector("#filter-fav").getAttribute("aria-pressed")).toBe("true");
    expect([...ctx.listing.querySelectorAll("#concerts .band a")].map((a) => a.textContent)).toEqual(["Tres"]);
  });
});

describe("persistence", () => {
  it("after a reload with the same storage favorites remain", async () => {
    const storage = fakeStorage();
    ctx = await mountApp({ path: "/bands/uno", storage });
    ctx.listing.querySelector(".band-card button.fav").click();
    unmountApp(ctx);
    ctx = await mountApp({ path: "/bands/uno", storage });
    expect(ctx.fav.has("uno")).toBe(true);
    expect(on(ctx.listing.querySelector(".band-card button.fav"))).toBe(true);
  });
});

describe("several tabs (storage event)", () => {
  it("repaints buttons and /favorites; ignores other keys", async () => {
    const storage = fakeStorage();
    ctx = await mountApp({ path: "/favorites", storage });
    expect(ctx.listing.querySelector("#favorites-empty")).toBeTruthy();
    storage.data.set(ctx.KEY, JSON.stringify({ v: 1, slugs: ["uno", "dos"] }));
    window.dispatchEvent(new StorageEvent("storage", { key: "otra-cosa" }));
    expect(ctx.fav.list()).toEqual([]); // ignorado
    window.dispatchEvent(new StorageEvent("storage", { key: ctx.KEY }));
    expect(ctx.listing.querySelectorAll(".favorite-bands li").length).toBe(2);
    expect(ctx.listing.querySelector(".favorite-bands .count")).toBeNull(); // el contador vive solo en la cabecera (BOLO-68)
    expect(ctx.listing.textContent).not.toMatch(/\d+ favoritos/);
    storage.data.clear();
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    expect(ctx.fav.list()).toEqual([]);
    expect(ctx.listing.querySelector("#favorites-empty")).toBeTruthy();
  });

  it("hearts on the band page update", async () => {
    const storage = fakeStorage();
    ctx = await mountApp({ path: "/bands/uno", storage });
    const heart = ctx.listing.querySelector(".band-card button.fav");
    storage.data.set(ctx.KEY, JSON.stringify({ v: 1, slugs: ["uno"] }));
    window.dispatchEvent(new StorageEvent("storage", { key: ctx.KEY }));
    expect(on(heart)).toBe(true);
  });
});
