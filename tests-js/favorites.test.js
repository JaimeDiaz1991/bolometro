// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { createFavorites, KEY, MAX_FAVORITES } from "../web/src/favorites.js";

const memory = (initial = {}) => {
  const data = { ...initial };
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; } };
};
const make = (storage = memory()) => {
  const target = new EventTarget();
  return { fav: createFavorites({ storage, target }), storage, target };
};

describe("favorites store", () => {
  it("uses a versioned key and format", () => {
    const { fav, storage } = make();
    fav.add("los-uno");
    expect(KEY).toBe("bolometro.favorites.v1");
    expect(JSON.parse(storage.data[KEY])).toEqual({ v: 1, slugs: ["los-uno"] });
  });

  it("add/remove/toggle are idempotent", () => {
    const { fav } = make();
    expect(fav.add("a")).toEqual({ ok: true, favorite: true });
    fav.add("a");
    expect(fav.list()).toEqual(["a"]);
    expect(fav.toggle("a")).toEqual({ ok: true, favorite: false });
    fav.remove("a");
    expect(fav.has("a")).toBe(false);
    expect(fav.toggle("a").favorite).toBe(true);
  });

  it.each(["{broken", "null", '{"v":2,"slugs":["a"]}', '{"v":1,"slugs":"a"}', "[]"])("tolerates corrupt data %s", (raw) => {
    const { fav } = make(memory({ [KEY]: raw }));
    expect(fav.list()).toEqual([]);
  });

  it("cleans duplicates and non-valid entries", () => {
    const { fav } = make(memory({ [KEY]: JSON.stringify({ v: 1, slugs: ["a", "a", 3, null, "B C", "b"] }) }));
    expect(fav.list()).toEqual(["a", "b"]);
  });

  it("rejects invalid slugs and the limit", () => {
    const { fav } = make();
    expect(fav.add("Bad Slug").ok).toBe(false);
    expect(fav.add("<img>").ok).toBe(false);
    for (let i = 0; i < MAX_FAVORITES; i++) fav.add(`b${i}`);
    expect(fav.add("one-more").ok).toBe(false);
    expect(fav.list()).toHaveLength(MAX_FAVORITES);
  });

  it("setItem failing gives status error, ok false and keeps memory", () => {
    const storage = { getItem: () => null, setItem: () => { throw new Error("quota"); } };
    const { fav } = make(storage);
    expect(fav.add("a")).toEqual({ ok: false, favorite: true });
    expect(fav.status()).toBe("error");
    expect(fav.has("a")).toBe(true);
  });

  it("works without localStorage", () => {
    const fav = createFavorites({ storage: null, target: new EventTarget() });
    expect(fav.status()).toBe("error");
    expect(fav.add("a").ok).toBe(false);
    expect(fav.list()).toEqual(["a"]);
  });

  it("notifies subscribers and stops after unsubscribe", () => {
    const { fav } = make();
    const fn = vi.fn();
    const off = fav.subscribe(fn);
    fav.add("a");
    off();
    fav.add("b");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("reloads on a storage event for its key or null, ignores others", () => {
    const { fav, storage, target } = make();
    const fn = vi.fn();
    fav.subscribe(fn);
    storage.data[KEY] = JSON.stringify({ v: 1, slugs: ["x"] });
    target.dispatchEvent(Object.assign(new Event("storage"), { key: "other" }));
    expect(fn).not.toHaveBeenCalled();
    target.dispatchEvent(Object.assign(new Event("storage"), { key: KEY }));
    expect(fav.list()).toEqual(["x"]);
    delete storage.data[KEY];
    target.dispatchEvent(Object.assign(new Event("storage"), { key: null }));
    expect(fav.list()).toEqual([]);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("prune removes orphans but never empties the list on an empty known list", () => {
    const { fav } = make();
    fav.add("a");
    fav.add("gone");
    fav.prune([]);
    expect(fav.list()).toEqual(["a", "gone"]);
    fav.prune(["a", "b"]);
    expect(fav.list()).toEqual(["a"]);
  });

  it("removeMany drops only the listed slugs, saves and notifies once", () => {
    const { fav, storage } = make();
    ["a", "b", "c"].forEach((s) => fav.add(s));
    const fn = vi.fn();
    fav.subscribe(fn);
    fav.removeMany(["a", "zzz", "c"]);
    expect(fav.list()).toEqual(["b"]);
    expect(JSON.parse(storage.data[KEY]).slugs).toEqual(["b"]);
    expect(fn).toHaveBeenCalledTimes(1);
    fav.removeMany([]);
    fav.removeMany(["nope"]);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
