// @vitest-environment happy-dom
// Favorites edge cases: broken storage, limit, corrupt data, deleted bands and API failures.
import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeApi, fakeStorage, mountApp, settle, unmountApp } from "./helpers/favorites-e2e.js";

let ctx;
afterEach(() => unmountApp(ctx));

const KEY = "bolometro.favorites.v1";
const seed = (slugs) => ({ [KEY]: JSON.stringify({ v: 1, slugs }) });
const heartOf = () => ctx.listing.querySelector(".band-card button.fav");

describe("storage unavailable", () => {
  it.each([
    ["the localStorage property throws", "throws"],
    ["getItem and setItem throw", fakeStorage({}, "blocked")],
  ])("%s: sigue en memoria, avisa y no revienta", async (_name, storage) => {
    ctx = await mountApp({ path: "/bands/uno", storage });
    expect(ctx.fav.status()).toBe("error");
    heartOf().click();
    expect(ctx.fav.has("uno")).toBe(true); // en memoria
    expect(heartOf().classList.contains("fav-error")).toBe(true);
    expect(ctx.toast().getAttribute("role")).toBe("alert");
    expect(ctx.toast().textContent).toContain("No se pudieron guardar");
    await ctx.go("/favorites");
    expect(ctx.listing.querySelector("[role=alert]").textContent).toContain("No se pudieron guardar");
    expect(ctx.listing.querySelectorAll(".favorite-bands li").length).toBe(1);
  });
});

describe("storage full", () => {
  it("the add stays in memory, returns ok:false and recovers later", async () => {
    const storage = fakeStorage({}, "full");
    ctx = await mountApp({ path: "/bands/uno", storage });
    expect(ctx.fav.add("uno")).toEqual({ ok: false, favorite: true });
    expect(ctx.fav.has("uno")).toBe(true);
    expect(ctx.fav.status()).toBe("error");
    storage.mode = "ok"; // el usuario libera espacio
    expect(ctx.fav.add("dos").ok).toBe(true);
    expect(ctx.fav.status()).toBe("ok");
    expect(JSON.parse(storage.data.get(KEY)).bands.map((b) => b.id)).toEqual(["uno", "dos"]);
  });

  it("the click shows the save error (not the limit one)", async () => {
    ctx = await mountApp({ path: "/bands/uno", storage: fakeStorage({}, "full") });
    heartOf().click();
    expect(ctx.toast().textContent).toBe(ctx.i18n.t("favoritesSaveError"));
  });
});

describe("limit of 200", () => {
  it("warns about the limit, not about a save failure", async () => {
    const slugs = Array.from({ length: 200 }, (_, i) => `grupo-${i}`);
    ctx = await mountApp({ path: "/bands/uno", storage: fakeStorage(seed(slugs)) });
    expect(ctx.fav.list().length).toBe(200);
    heartOf().click();
    expect(ctx.fav.has("uno")).toBe(false);
    expect(ctx.toast().textContent).toBe(ctx.i18n.t("favoritesLimit"));
    expect(ctx.toast().getAttribute("role")).toBe("alert");
  });
});

describe("corrupt data", () => {
  const many = Array.from({ length: 250 }, (_, i) => `g${i}`);
  it.each([
    ["broken JSON", "{not json"],
    ["null value", "null"],
    ["different version", JSON.stringify({ v: 2, slugs: ["uno"] })],
    ["slugs is not an array", JSON.stringify({ v: 1, slugs: "uno" })],
    ["invalid slugs", JSON.stringify({ v: 1, slugs: [1, null, "Mayus", "with space", {}] })],
  ])("%s: empty list and the app works", async (_name, raw) => {
    const storage = fakeStorage({ [KEY]: raw });
    ctx = await mountApp({ path: "/bands/uno", storage });
    expect(ctx.fav.list()).toEqual([]);
    heartOf().click();
    // the next save overwrites the corrupt value
    expect(JSON.parse(storage.data.get(KEY))).toEqual({ version: 2, bands: [{ id: "uno", addedAt: expect.any(String) }] });
  });

  it("duplicates and more than 200: cleaned and truncated", async () => {
    ctx = await mountApp({ path: "/", storage: fakeStorage(seed(["uno", "uno", "dos", ...many])) });
    const list = ctx.fav.list();
    expect(list.slice(0, 2)).toEqual(["uno", "dos"]);
    expect(new Set(list).size).toBe(list.length);
    expect(list.length).toBe(200);
  });
});

describe("deleted band", () => {
  it("a favorite missing from /api/bands is pruned", async () => {
    const storage = fakeStorage(seed(["uno", "borrado"]));
    ctx = await mountApp({ path: "/favorites", storage });
    expect(ctx.fav.list()).toEqual(["uno"]);
    expect(JSON.parse(storage.data.get(KEY)).bands.map((b) => b.id)).toEqual(["uno"]);
  });

  it("with an empty or failed /api/bands nothing is pruned and the slug is shown", async () => {
    for (const fetchBands of [async () => ({ bands: [] }), async () => { throw new Error("down"); }]) {
      ctx = await mountApp({ path: "/favorites", storage: fakeStorage(seed(["uno", "borrado"])), api: fakeApi({ fetchBands }) });
      expect(ctx.fav.list()).toEqual(["uno", "borrado"]);
      const names = [...ctx.listing.querySelectorAll(".favorite-bands li a:not(.favorite-tickets)")].map((a) => a.textContent);
      expect(names).toEqual(["uno", "borrado"]);
      unmountApp(ctx);
    }
    ctx = undefined;
  });
});

describe("no network or API down", () => {
  it("/favorites paints slugs if /api/bands fails and hearts keep working", async () => {
    const api = fakeApi({ fetchBands: async () => { throw Object.assign(new Error("x"), { kind: "offline" }); } });
    ctx = await mountApp({ path: "/favorites", storage: fakeStorage(seed(["dos"])), api });
    expect(ctx.listing.querySelector(".favorite-bands li a:not(.favorite-tickets)").textContent).toBe("dos");
    ctx.heart("dos", ctx.listing).click();
    expect(ctx.fav.has("dos")).toBe(false);
    expect(ctx.listing.querySelector("#favorites-empty")).toBeTruthy();
  });

  it("/favorites shows an error with retry when /api/concerts fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let fail = true;
    const api = fakeApi({ fetchConcerts: async () => { if (fail) throw Object.assign(new Error("x"), { kind: "server" }); return { concerts: [], sources: [] }; } });
    ctx = await mountApp({ path: "/favorites", storage: fakeStorage(seed(["dos"])), api });
    expect(ctx.listing.querySelector("[role=alert]").textContent).toContain("servidor");
    fail = false;
    ctx.listing.querySelector("button.retry").click();
    await settle();
    expect(ctx.listing.querySelector(".favorite-bands li")).toBeTruthy();
  });

  it("the listing shows an error if /api/concerts fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const api = fakeApi({ fetchConcerts: async () => { throw Object.assign(new Error("x"), { kind: "offline" }); } });
    ctx = await mountApp({ path: "/", api });
    expect(ctx.listing.querySelector("[role=alert]").textContent).toContain("Sin conexi\u00f3n");
  });

  it("the error toast lasts 10 s", async () => {
    ctx = await mountApp({ path: "/bands/uno", storage: fakeStorage({}, "full") });
    vi.useFakeTimers();
    heartOf().click();
    vi.advanceTimersByTime(9000);
    expect(ctx.toast().hidden).toBe(false);
    vi.advanceTimersByTime(1500);
    expect(ctx.toast().hidden).toBe(true);
  });
});

describe("favorites page with bandIds (BOLO-45)", () => {
  it("removes notFound, asks again for a new favorite and not after a removal", async () => {
    const asked = [];
    const fetchConcerts = async ({ bandIds }) => {
      asked.push(bandIds);
      return { concerts: [], sources: [], notFound: bandIds.filter((s) => s === "borrado") };
    };
    const fetchBands = async () => { throw new Error("down"); };
    ctx = await mountApp({ path: "/favorites", storage: fakeStorage(seed(["uno", "borrado"])), api: fakeApi({ fetchConcerts, fetchBands }) });
    expect(ctx.fav.list()).toEqual(["uno"]);
    expect(asked).toEqual([["uno", "borrado"]]);
    ctx.fav.add("dos");
    await settle();
    expect(asked.at(-1)).toEqual(["uno", "dos"]);
    ctx.fav.remove("dos");
    await settle();
    expect(asked).toHaveLength(2);
  });
});
