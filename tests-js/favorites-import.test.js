// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { favorites } from "../web/src/favorites.js";
import { paintFavorites } from "../web/src/favorites-view.js";
import { mountToast } from "../web/src/toast.js";
import { setLanguage } from "../web/src/i18n.js";
import es from "../web/src/locales/es.json";
import en from "../web/src/locales/en.json";

const bands = [{ slug: "a", name: "A" }, { slug: "b", name: "B" }, { slug: "c", name: "C" }];
let container;
let state;
const paint = (extra = {}) => {
  container = document.createElement("div");
  document.body.replaceChildren(container);
  mountToast();
  state = { share: null, ...extra };
  paintFavorites(container, { bands, data: { concerts: [] }, state });
};
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  setLanguage("es", { storage: null });
  localStorage.clear();
  favorites.list().forEach((s) => favorites.remove(s));
  history.replaceState(null, "", "/favorites?g=a,b");
});

describe("import notice", () => {
  it("shows the notice and saves nothing until confirmed", () => {
    paint({ share: { slugs: ["a", "b"], unknown: 1 } });
    const box = container.querySelector(".share-incoming");
    expect(box.getAttribute("role")).toBe("status");
    expect(box.textContent).toContain("2 grupos");
    expect(box.textContent).toContain("1 grupo");
    expect(favorites.list()).toEqual([]);
  });
  it("adds on confirm, merges and cleans the URL", () => {
    favorites.add("c");
    paint({ share: { slugs: ["a", "c"], unknown: 0 } });
    container.querySelector(".share-add").click();
    expect(favorites.list().sort()).toEqual(["a", "c"]);
    expect(location.search).toBe("");
    expect(container.querySelector(".share-incoming")).toBeNull();
    expect(container.querySelector("#share-status").textContent).toContain("1 grupo");
  });
  it("dismiss saves nothing and cleans the URL", () => {
    paint({ share: { slugs: ["a"], unknown: 0 } });
    container.querySelector(".share-discard").click();
    expect(favorites.list()).toEqual([]);
    expect(location.search).toBe("");
    expect(container.querySelector(".share-incoming")).toBeNull();
  });
  it("tells when no band of the link exists", () => {
    paint({ share: { slugs: [], unknown: 2 } });
    expect(container.querySelector(".share-incoming").textContent).toContain(es.favoritesShareNone);
    expect(container.querySelector(".share-add")).toBeNull();
  });
  it("is in English", () => {
    setLanguage("en", { storage: null });
    paint({ share: { slugs: ["a"], unknown: 0 } });
    expect(container.querySelector(".share-add").textContent).toBe(en.favoritesShareAdd);
  });
});

describe("copy link", () => {
  it("copies with the clipboard", async () => {
    favorites.addMany(["a", "b"]);
    const writeText = vi.fn().mockResolvedValue();
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    paint();
    container.querySelector(".share-copy").click();
    await flush();
    expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/\/favorites\?g=a,b$/));
    expect(container.querySelector("#share-status").textContent).toBe(es.favoritesShareCopied);
  });
  it("falls back to a selectable field", async () => {
    favorites.addMany(["a"]);
    Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn().mockRejectedValue(new Error("no")) }, configurable: true });
    paint();
    container.querySelector(".share-copy").click();
    await flush();
    const input = container.querySelector("input.share-link");
    expect(input.readOnly).toBe(true);
    expect(input.value).toMatch(/\/favorites\?g=a$/);
  });
  it("hides copy and download with no favorites", () => {
    paint();
    expect(container.querySelector(".share-copy")).toBeNull();
    expect(container.querySelector(".share-download")).toBeNull();
    expect(container.querySelector("input[type=file]")).not.toBeNull();
  });
});

describe("file import", () => {
  const pick = async (text, size) => {
    const input = container.querySelector("input[type=file]");
    const file = { size: size ?? text.length, text: async () => text };
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    input.dispatchEvent(new Event("change"));
    await flush();
  };
  it("adds from a valid file", async () => {
    paint();
    await pick('{"v":1,"slugs":["a","b"]}');
    expect(favorites.list()).toEqual(["a", "b"]);
    expect(container.querySelector("#share-status").textContent).toContain("2 grupos");
  });
  it("rejects a broken file without changing the list", async () => {
    favorites.add("c");
    paint();
    await pick("{roto");
    expect(favorites.list()).toEqual(["c"]);
    expect(container.querySelector("#share-status").textContent).toBe(es.favoritesImportInvalid);
  });
  it("rejects a file over the limit", async () => {
    paint();
    await pick('{"v":1,"slugs":["a"]}', 20000);
    expect(favorites.list()).toEqual([]);
    expect(container.querySelector("#share-status").textContent).toBe(es.favoritesImportTooBig);
  });
  it("downloads the backup", () => {
    favorites.addMany(["a"]);
    const create = vi.fn(() => "blob:x");
    URL.createObjectURL = create;
    URL.revokeObjectURL = vi.fn();
    paint();
    container.querySelector(".share-download").click();
    expect(create).toHaveBeenCalled();
  });
});
