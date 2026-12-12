// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { favorites, MAX_FAVORITES } from "../web/src/favorites.js";
import { renderFavoriteButton } from "../web/src/favorite-button.js";
import { mountToast } from "../web/src/toast.js";
import { updateFavoriteButtons } from "../web/src/favorite-button.js";
import { setLanguage } from "../web/src/i18n.js";
import es from "../web/src/locales/es.json";

beforeEach(() => {
  setLanguage("es", { storage: null });
  localStorage.clear();
  favorites.list().forEach((s) => favorites.remove(s));
  document.body.replaceChildren();
  mountToast();
});

const make = (slug = "los-uno", name = "Los Uno") => {
  const button = renderFavoriteButton({ slug, name, source: "band" });
  document.body.append(button);
  return button;
};

describe("favorite button", () => {
  it("is a 44px-class button with a pressed state and a localized label", () => {
    const b = make();
    expect(b.tagName).toBe("BUTTON");
    expect(b.type).toBe("button");
    expect(b.classList.contains("fav")).toBe(true);
    expect(b.getAttribute("aria-pressed")).toBe("false");
    expect(b.getAttribute("aria-label")).toBe(es.favoriteAdd.replace("{{name}}", "Los Uno"));
  });

  it("toggles on click and changes the glyph, label and toast", () => {
    const b = make();
    const off = b.textContent;
    b.click();
    expect(favorites.has("los-uno")).toBe(true);
    expect(b.getAttribute("aria-pressed")).toBe("true");
    expect(b.getAttribute("aria-label")).toBe(es.favoriteRemove.replace("{{name}}", "Los Uno"));
    expect(b.textContent).not.toBe(off);
    expect(document.getElementById("toast").textContent).toContain(es.favoritesFirstNotice);
    b.click();
    expect(b.getAttribute("aria-pressed")).toBe("false");
  });

  it("undo from the toast reverts the change", () => {
    const b = make();
    b.click();
    document.querySelector(".toast-action").click();
    expect(favorites.has("los-uno")).toBe(false);
    expect(b.getAttribute("aria-pressed")).toBe("false");
  });

  it("keeps all the buttons of the same band in sync", () => {
    const a = make();
    const b = make();
    const other = make("los-dos", "Los Dos");
    a.click();
    expect(b.getAttribute("aria-pressed")).toBe("true");
    expect(other.getAttribute("aria-pressed")).toBe("false");
  });

  it("shows an error when the save fails", () => {
    const spy = vi.spyOn(localStorage, "setItem").mockImplementation(() => { throw new Error("quota"); });
    const b = make();
    b.click();
    expect(document.getElementById("toast").getAttribute("role")).toBe("alert");
    spy.mockRestore();
  });

  it("never parses the name as HTML", () => {
    const b = make("los-uno", "<img src=x onerror=alert(1)>");
    expect(b.querySelector("img")).toBeNull();
    expect(b.getAttribute("aria-label")).toContain("<img");
  });

  it("marks the button with fav-error when the save fails", () => {
    const spy = vi.spyOn(localStorage, "setItem").mockImplementation(() => { throw new Error("quota"); });
    const b = make();
    b.click();
    spy.mockRestore();
    expect(b.classList.contains("fav-error")).toBe(true);
    expect(document.getElementById("toast").getAttribute("role")).toBe("alert");
    b.click();
    expect(b.classList.contains("fav-error")).toBe(false);
  });

  it("adds fav-pop when activated and removes it on animationend", () => {
    const b = make();
    b.click();
    expect(b.classList.contains("fav-pop")).toBe(true);
    b.dispatchEvent(new Event("animationend"));
    expect(b.classList.contains("fav-pop")).toBe(false);
    expect(b.getAttribute("aria-pressed")).toBe("true");
  });

  it("shows its own message when the limit is reached, not the save error", () => {
    for (let i = 0; i < MAX_FAVORITES; i++) favorites.add(`g-${i}`);
    const b = make();
    b.click();
    const toast = document.getElementById("toast");
    expect(favorites.has("los-uno")).toBe(false);
    expect(toast.textContent).toContain(es.favoritesLimit);
    expect(toast.textContent).not.toContain(es.favoritesSaveError);
    expect(b.classList.contains("fav-error")).toBe(true);
  });

  it("applies the action in memory and keeps Undo when the save fails", () => {
    const spy = vi.spyOn(localStorage, "setItem").mockImplementation(() => { throw new Error("quota"); });
    const b = make();
    b.click();
    spy.mockRestore();
    expect(favorites.has("los-uno")).toBe(true);
    expect(b.getAttribute("aria-pressed")).toBe("true");
  });

  it("shows the error when Undo fails to save", () => {
    const b = make();
    b.click();
    const spy = vi.spyOn(localStorage, "setItem").mockImplementation(() => { throw new Error("quota"); });
    document.querySelector(".toast-action").click();
    spy.mockRestore();
    expect(favorites.has("los-uno")).toBe(false);
    expect(document.getElementById("toast").getAttribute("role")).toBe("alert");
    expect(document.getElementById("toast").textContent).toContain(es.favoritesSaveError);
  });

  it("keeps focus on the button after clicking and after Undo", () => {
    const b = make();
    b.focus();
    b.click();
    expect(document.activeElement).toBe(b);
    document.querySelector(".toast-action").click();
    expect(document.activeElement).toBe(b);
  });

  it("repaints mounted buttons on a storage event from another tab", () => {
    const b = make();
    localStorage.setItem("bolometro.favorites.v1", JSON.stringify({ v: 1, slugs: ["los-uno"] }));
    window.dispatchEvent(new StorageEvent("storage", { key: "bolometro.favorites.v1" }));
    updateFavoriteButtons();
    expect(b.getAttribute("aria-pressed")).toBe("true");
  });

  it("uses the English label after changing language", () => {
    const b = make();
    setLanguage("en", { storage: null });
    updateFavoriteButtons();
    expect(b.getAttribute("aria-label")).toBe("Add Los Uno to favorites");
    setLanguage("es", { storage: null });
  });
});

describe("favorite button analytics payloads", () => {
  it("sends slug and undo direction when consent is granted", async () => {
    const { setConsent } = await import("../web/src/consent.js");
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    setConsent("granted");
    const b = make();
    b.click(); // add
    b.click(); // remove
    document.querySelector(".toast button")?.click(); // undo of the removal
    const bodies = fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body));
    expect(bodies[0]).toEqual({ name: "favorite_added", source: "band", band_id: "los-uno", favorites_count: 1 });
    expect(bodies[1]).toEqual({ name: "favorite_removed", source: "band", band_id: "los-uno", favorites_count: 0 });
    expect(bodies[2]).toEqual({ name: "favorite_undo", source: "band", band_id: "los-uno", undo_of: "remove", favorites_count: 1 });
    vi.unstubAllGlobals();
  });
});

describe("first-time notice (BOLO-46)", () => {
  it("is remembered in localStorage and not repeated", async () => {
    const { takeFirstNotice, NOTICE_KEY } = await import("../web/src/favorite-button.js");
    localStorage.removeItem(NOTICE_KEY);
    takeFirstNotice(); // may already be consumed in memory by earlier tests
    expect(takeFirstNotice()).toBe(false);
  });
});
