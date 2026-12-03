// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { favorites } from "../web/src/favorites.js";
import { renderFavoriteButton } from "../web/src/favorite-button.js";
import { mountToast } from "../web/src/toast.js";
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
    expect(document.getElementById("toast").textContent).toContain(es.favoritesStorageNote);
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
});
