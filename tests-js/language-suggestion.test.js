// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { STORAGE_KEY, setLanguage } from "../web/src/i18n.js";
import { suggestLanguage } from "../web/src/language-suggestion.js";

let storage;
beforeEach(() => {
  storage = { data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = v; } };
  setLanguage("es", { storage: { getItem: () => null, setItem() {} } });
  document.body.innerHTML = "";
  history.replaceState(null, "", "/");
});

describe("language suggestion (no redirect)", () => {
  it("shows in English on / with an English browser and no stored choice, once", () => {
    expect(suggestLanguage({ pathname: "/", storage, navigatorLanguage: "en-GB" })).toBe(true);
    expect(document.getElementById("toast").textContent).toContain("View this page in English");
    expect(storage.data[STORAGE_KEY]).toBe("es");
    expect(suggestLanguage({ pathname: "/", storage, navigatorLanguage: "en-GB" })).toBe(false);
  });

  it("the action goes to /en", () => {
    suggestLanguage({ pathname: "/", storage, navigatorLanguage: "en-US" });
    document.querySelector(".toast-action").click();
    expect(location.pathname).toBe("/en");
  });

  it("never on other routes, on /en, or with a Spanish browser", () => {
    for (const pathname of ["/bands/x", "/en", "/en/bands/x", "/favorites"]) {
      expect(suggestLanguage({ pathname, storage, navigatorLanguage: "en-US" })).toBe(false);
    }
    expect(suggestLanguage({ pathname: "/", storage, navigatorLanguage: "es-ES" })).toBe(false);
    expect(document.getElementById("toast")).toBeNull();
  });
});
