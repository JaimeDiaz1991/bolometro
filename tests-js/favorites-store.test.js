// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { createFavoritesStore, STORAGE_KEY, CURRENT_VERSION, MAX_FAVORITES, parseStored } from "../web/src/favorites-store.js";

const NOW = "2026-01-01T00:00:00.000Z";
const memory = (initial = {}) => {
  const data = { ...initial };
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; } };
};
const make = (storage = memory()) => {
  const target = new EventTarget();
  const store = createFavoritesStore({ storage, target, now: () => NOW });
  return { store, storage, target };
};
const v2 = (bands) => JSON.stringify({ version: 2, bands });

describe("favoritesStore", () => {
  it("add persists in v2 format with a valid addedAt", () => {
    const { store, storage } = make();
    expect(store.add("los-uno")).toEqual({ ok: true, favorite: true });
    expect(CURRENT_VERSION).toBe(2);
    expect(store.getAll()).toEqual([{ id: "los-uno", addedAt: NOW }]);
    expect(JSON.parse(storage.data[STORAGE_KEY])).toEqual({ version: 2, bands: [{ id: "los-uno", addedAt: NOW }] });
    expect(store.isFavorite("los-uno")).toBe(true);
  });

  it("remove deletes and is a no-op for unknown ids", () => {
    const { store } = make();
    store.add("a");
    expect(store.remove("zzz")).toEqual({ ok: true, favorite: false });
    expect(store.remove("a")).toEqual({ ok: true, favorite: false });
    expect(store.getAll()).toEqual([]);
  });

  it("getAll returns a copy", () => {
    const { store } = make();
    store.add("a");
    store.getAll().push({ id: "x" });
    store.getAll()[0].id = "hacked";
    expect(store.getAll()).toEqual([{ id: "a", addedAt: NOW }]);
  });

  it("double add and duplicated stored entries give a single one", () => {
    const { store } = make(memory({ [STORAGE_KEY]: v2([{ id: "a", addedAt: NOW }, { id: "a", addedAt: NOW }]) }));
    store.add("a");
    expect(store.getAll()).toHaveLength(1);
  });

  it.each(["{broken", "null", "[]", '{"version":2,"bands":"a"}', '{"version":99,"bands":[{"id":"a"}]}', ""])(
    "tolerates corrupt data %j",
    (raw) => {
      const { store } = make(memory({ [STORAGE_KEY]: raw }));
      expect(store.getAll()).toEqual([]);
    },
  );

  it("cleans invalid entries and fixes a bad addedAt", () => {
    const raw = v2([{ id: "a", addedAt: "no-date" }, 3, null, { id: "B C" }, { id: "b", addedAt: "2025-05-05T10:00:00.000Z" }, { id: "c", addedAt: 1700000000000 }]);
    const { store } = make(memory({ [STORAGE_KEY]: raw }));
    expect(store.getAll()).toEqual([
      { id: "a", addedAt: NOW },
      { id: "b", addedAt: "2025-05-05T10:00:00.000Z" },
      { id: "c", addedAt: new Date(1700000000000).toISOString() },
    ]);
  });

  it("storage null: status error, memory kept, ok false", () => {
    const { store } = make(null);
    expect(store.status()).toBe("error");
    expect(store.add("a").ok).toBe(false);
    expect(store.isFavorite("a")).toBe(true);
  });

  it("getItem throwing does not break", () => {
    const { store } = make({ getItem: () => { throw new Error("blocked"); }, setItem: () => {} });
    expect(store.getAll()).toEqual([]);
    expect(store.status()).toBe("error");
  });

  it("setItem throwing (quota) keeps state in memory", () => {
    const { store } = make({ getItem: () => null, setItem: () => { throw new Error("quota"); } });
    expect(store.add("a")).toEqual({ ok: false, favorite: true });
    expect(store.status()).toBe("error");
    expect(store.isFavorite("a")).toBe(true);
  });

  it("migrates v1 keeping order and rewrites as v2", () => {
    const { store, storage } = make(memory({ [STORAGE_KEY]: JSON.stringify({ v: 1, slugs: ["b", "a", "b", "Bad Slug"] }) }));
    expect(store.getAll()).toEqual([{ id: "b", addedAt: NOW }, { id: "a", addedAt: NOW }]);
    expect(JSON.parse(storage.data[STORAGE_KEY])).toEqual({ version: 2, bands: store.getAll() });
  });

  it("does not rewrite a valid v2", () => {
    const raw = v2([{ id: "a", addedAt: NOW }]);
    const setItem = vi.fn();
    make({ getItem: () => raw, setItem });
    expect(setItem).not.toHaveBeenCalled();
  });

  it("parseStored reports migration", () => {
    expect(parseStored('{"v":1,"slugs":["a"]}', NOW)).toEqual({ bands: [{ id: "a", addedAt: NOW }], migrated: true });
    expect(parseStored(v2([{ id: "a", addedAt: NOW }]), NOW).migrated).toBe(false);
  });

  it("reloads on storage event for its key or null, ignores others", () => {
    const { store, storage, target } = make();
    const fn = vi.fn();
    store.subscribe(fn);
    storage.data[STORAGE_KEY] = v2([{ id: "x", addedAt: NOW }]);
    target.dispatchEvent(Object.assign(new Event("storage"), { key: "other" }));
    expect(fn).not.toHaveBeenCalled();
    target.dispatchEvent(Object.assign(new Event("storage"), { key: STORAGE_KEY }));
    expect(store.isFavorite("x")).toBe(true);
    delete storage.data[STORAGE_KEY];
    target.dispatchEvent(Object.assign(new Event("storage"), { key: null }));
    expect(store.getAll()).toEqual([]);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("subscribe / unsubscribe and toggle", () => {
    const { store } = make();
    const fn = vi.fn();
    const off = store.subscribe(fn);
    expect(store.toggle("a")).toEqual({ ok: true, favorite: true });
    expect(store.toggle("a")).toEqual({ ok: true, favorite: false });
    off();
    store.add("b");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("rejects invalid ids and enforces the limit", () => {
    const { store } = make();
    expect(store.add("Bad Slug").ok).toBe(false);
    for (let i = 0; i < MAX_FAVORITES; i++) store.add(`b${i}`);
    expect(store.add("one-more").ok).toBe(false);
    expect(store.getAll()).toHaveLength(MAX_FAVORITES);
  });

  it("prune drops orphans; empty list removes nothing", () => {
    const { store } = make();
    store.add("a");
    store.add("gone");
    store.prune([]);
    store.prune(undefined);
    expect(store.getAll()).toHaveLength(2);
    store.prune(["a", "b"]);
    expect(store.getAll().map((b) => b.id)).toEqual(["a"]);
  });

  it("addMany writes once, skips duplicates and invalid ids", () => {
    const { store, storage } = make();
    store.add("a");
    const write = vi.spyOn(storage, "setItem");
    expect(store.addMany(["a", "b", "b", "Bad Slug"])).toEqual({ ok: true, added: 1 });
    expect(write).toHaveBeenCalledTimes(1);
    expect(store.getAll()).toEqual([{ id: "a", addedAt: NOW }, { id: "b", addedAt: NOW }]);
  });
});
