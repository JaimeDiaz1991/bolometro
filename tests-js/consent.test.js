// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { _resetSnoozeForTests, CONSENT_KEY, getConsent, hasConsent, isSnoozed, setConsent, snooze, SNOOZE_DAYS, SNOOZE_KEY, VISITED_KEY } from "../web/src/consent.js";
import { FAVORITE_ADDED_EVENT, initConsent, openConsentSettings } from "../web/src/consent-banner.js";
import { setLanguage } from "../web/src/i18n.js";

beforeEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  _resetSnoozeForTests();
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

describe("consent notice", () => {
  const ask = () => document.dispatchEvent(new CustomEvent(FAVORITE_ADDED_EVENT));
  let box;
  beforeEach(() => {
    document.body.innerHTML = '<div id="c"></div>';
    box = document.getElementById("c");
    initConsent(box);
  });

  it("is not shown on load, only after the first favorite", () => {
    expect(box.querySelector("button")).toBeNull();
    ask();
    expect(box.querySelectorAll("button")).toHaveLength(3);
    expect(box.textContent).toContain("Sin cuenta");
    expect(box.querySelector('a[href="/privacidad"]')).not.toBeNull();
  });
  it("saves the choice and does not ask again", () => {
    ask();
    box.querySelector("button").click();
    expect(getConsent()).toBe("granted");
    expect(box.querySelector("button")).toBeNull();
    ask();
    expect(box.querySelector("button")).toBeNull();
  });
  it("closing = not now: no decision, waits before asking again", () => {
    ask();
    box.querySelectorAll("button")[2].click();
    expect(getConsent()).toBeNull();
    expect(isSnoozed()).toBe(true);
    ask();
    expect(box.querySelector("button")).toBeNull();
    expect(isSnoozed(Date.now() + (SNOOZE_DAYS + 1) * 86400000)).toBe(false);
    _resetSnoozeForTests();
    localStorage.setItem(SNOOZE_KEY, String(Date.now() - (SNOOZE_DAYS + 1) * 86400000));
    ask();
    expect(box.querySelectorAll("button")).toHaveLength(3);
  });
  it("Escape closes it as not now", () => {
    ask();
    box.querySelector("section").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(box.querySelector("button")).toBeNull();
    expect(isSnoozed()).toBe(true);
  });
  it("can be reopened from the footer to change the decision, even if snoozed or decided", () => {
    setConsent("granted");
    openConsentSettings();
    expect(box.textContent).toContain("activada");
    box.querySelectorAll("button")[1].click();
    expect(getConsent()).toBe("denied");
  });
  it("a decision clears the snooze", () => {
    snooze();
    setConsent("denied");
    expect(isSnoozed()).toBe(false);
  });
  it("marks the body while open so the toast and the page leave room", () => {
    ask();
    expect(document.body.classList.contains("consent-open")).toBe(true);
    box.querySelectorAll("button")[2].click();
    expect(document.body.classList.contains("consent-open")).toBe(false);
  });
  it("returns focus to the heart after closing an automatic notice", () => {
    document.body.insertAdjacentHTML("afterbegin", '<button id="h">h</button>');
    document.getElementById("h").focus();
    ask();
    box.querySelectorAll("button")[2].click();
    expect(document.activeElement.id).toBe("h");
  });
  it("Escape works from anywhere while open", () => {
    ask();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(box.querySelector("button")).toBeNull();
  });
  it("follows the privacy link: closes without a decision", () => {
    ask();
    box.querySelector("a").click();
    expect(box.querySelector("button")).toBeNull();
    expect(getConsent()).toBeNull();
  });
  it("without storage it does not ask again in the same session", () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); }, removeItem: () => {} });
    ask();
    box.querySelectorAll("button")[2].click();
    ask();
    expect(box.querySelector("button")).toBeNull();
  });
});
