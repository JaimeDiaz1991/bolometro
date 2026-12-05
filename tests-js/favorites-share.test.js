import { describe, expect, it } from "vitest";
import { buildShareUrl, exportJson, mergeFavorites, parseImport, parseShareParam } from "../web/src/favorites-share.js";
import { MAX_FAVORITES, createFavorites } from "../web/src/favorites.js";

describe("parseShareParam", () => {
  it("returns valid unique slugs", () => expect(parseShareParam("?g=a,b,a")).toEqual(["a", "b"]));
  it("ignores garbage, uppercase and markup", () => {
    expect(parseShareParam("?g=A,%3Cscript%3E,,ok-1,a b")).toEqual(["ok-1"]);
  });
  it("handles a missing parameter", () => {
    expect(parseShareParam("")).toEqual([]);
    expect(parseShareParam("?x=1")).toEqual([]);
    expect(parseShareParam(undefined)).toEqual([]);
  });
  it("caps at 200", () => {
    const many = Array.from({ length: 300 }, (_, i) => `b${i}`).join(",");
    expect(parseShareParam(`?g=${many}`)).toHaveLength(MAX_FAVORITES);
  });
});

describe("buildShareUrl", () => {
  it("builds ES and EN links and round-trips", () => {
    const es = buildShareUrl(["a", "b"], { origin: "https://x.test" });
    expect(es).toBe("https://x.test/favorites?g=a,b");
    expect(buildShareUrl(["a"], { origin: "https://x.test", lang: "en" })).toBe("https://x.test/en/favorites?g=a");
    expect(parseShareParam(new URL(es).search)).toEqual(["a", "b"]);
  });
});

describe("parseImport", () => {
  it("round-trips exportJson", () => expect(parseImport(exportJson(["a", "b"]))).toEqual(["a", "b"]));
  it("rejects broken JSON, other versions and wrong shapes", () => {
    expect(parseImport("{nope")).toBeNull();
    expect(parseImport('{"v":2,"slugs":["a"]}')).toBeNull();
    expect(parseImport('{"v":1}')).toBeNull();
    expect(parseImport("null")).toBeNull();
  });
  it("drops invalid slugs", () => expect(parseImport('{"v":1,"slugs":["a","<b>",3]}')).toEqual(["a"]));
});

describe("mergeFavorites", () => {
  it("unites without duplicates", () => {
    expect(mergeFavorites(["a"], ["a", "b"])).toEqual({ slugs: ["a", "b"], added: 1, skipped: 0 });
  });
  it("respects the cap", () => {
    const cur = Array.from({ length: 199 }, (_, i) => `c${i}`);
    const r = mergeFavorites(cur, ["x", "y"]);
    expect(r.slugs).toHaveLength(MAX_FAVORITES);
    expect(r).toMatchObject({ added: 1, skipped: 1 });
  });
});

describe("addMany", () => {
  const mem = (fail = false) => {
    const data = {};
    return { sets: 0, getItem: (k) => data[k] ?? null, setItem(k, v) { if (fail) throw new Error("q"); this.sets++; data[k] = v; } };
  };
  it("writes and notifies once", () => {
    const st = mem();
    const f = createFavorites({ storage: st, target: null });
    let n = 0;
    f.subscribe(() => n++);
    expect(f.addMany(["a", "b", "a", "<x>"])).toEqual({ ok: true, added: 2 });
    expect(st.sets).toBe(1);
    expect(n).toBe(1);
    expect(f.list()).toEqual(["a", "b"]);
  });
  it("respects the cap", () => {
    const f = createFavorites({ storage: mem(), target: null });
    f.addMany(Array.from({ length: 250 }, (_, i) => `b${i}`));
    expect(f.list()).toHaveLength(MAX_FAVORITES);
  });
  it("reports storage errors", () => {
    const f = createFavorites({ storage: mem(true), target: null });
    expect(f.addMany(["a"]).ok).toBe(false);
    expect(f.status()).toBe("error");
  });
});
