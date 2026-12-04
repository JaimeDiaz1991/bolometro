// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CONSENT_KEY, getConsent, hasConsent, setConsent, VISITED_KEY } from "../web/src/consent.js";
import { renderConsent } from "../web/src/consent-banner.js";
import { setLanguage } from "../web/src/i18n.js";

beforeEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
  setLanguage("es", { storage: null });
});

describe("consent state", () => {
  it("is undecided by default and sends nothing", () => {
    expect(getConsent()).toBeNull();
    expect(hasConsent()).toBe(false);
  });
  it("persists granted and denied; ignores garbage", () => {
    expect(setConsent("granted")).toBe(true);
    expect(getConsent()).toBe("granted");
    expect(setConsent("denied")).toBe(true);
    expect(getConsent()).toBe("denied");
    expect(setConsent("maybe")).toBe(false);
    localStorage.setItem(CONSENT_KEY, "banana");
    expect(getConsent()).toBeNull();
  });
  it("denying forgets the visited flag", () => {
    localStorage.setItem(VISITED_KEY, "1");
    setConsent("denied");
    expect(localStorage.getItem(VISITED_KEY)).toBeNull();
  });
  it("denying also forgets the session visit flag", () => {
    sessionStorage.setItem("bolometro.visit-sent.v1", "1");
    setConsent("denied");
    expect(sessionStorage.getItem("bolometro.visit-sent.v1")).toBeNull();
  });
  it("broken storage never throws", () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); } });
    expect(getConsent()).toBeNull();
    expect(setConsent("granted")).toBe(false);
  });
});

describe("consent banner", () => {
  it("asks once, saves the choice and then offers the preferences button", () => {
    const box = document.createElement("div");
    renderConsent(box);
    const [accept] = box.querySelectorAll("button");
    expect(accept.textContent).toBe("Aceptar");
    expect(box.querySelectorAll("button")).toHaveLength(2);
    accept.click();
    expect(getConsent()).toBe("granted");
    expect(box.querySelectorAll("button")).toHaveLength(1);
    box.querySelector("button").click(); // reopen
    expect(box.querySelectorAll("button")).toHaveLength(2);
    box.querySelectorAll("button")[1].click(); // reject
    expect(getConsent()).toBe("denied");
  });
});
