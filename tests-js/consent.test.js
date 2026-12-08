// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { _resetSnoozeForTests, hasVitalsConsent, needsReconsent, CONSENT_KEY, getConsent, hasConsent, isSnoozed, setConsent, snooze, SNOOZE_DAYS, SNOOZE_KEY, VISITED_KEY } from "../web/src/consent.js";
import { FAVORITE_ADDED_EVENT, initConsent, openConsentSettings } from "../web/src/consent-banner.js";
import { installPopoverPolyfill } from "./helpers/popover-polyfill.js";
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

describe("consent version (BOLO-97)", () => {
  it("a new acceptance covers vitals; the legacy one only covers favorites", () => {
    localStorage.setItem(CONSENT_KEY, "granted");
    expect(hasConsent()).toBe(true);
    expect(hasVitalsConsent()).toBe(false);
    expect(needsReconsent()).toBe(true);
    setConsent("granted");
    expect(hasVitalsConsent()).toBe(true);
    expect(needsReconsent()).toBe(false);
    setConsent("denied");
    expect(hasVitalsConsent()).toBe(false);
    expect(needsReconsent()).toBe(false);
  });
  it("the notice is shown again to a legacy acceptance and is snoozed if closed", () => {
    document.body.innerHTML = '<div id="c"></div>';
    const box = document.getElementById("c");
    initConsent(box);
    localStorage.setItem(CONSENT_KEY, "granted");
    document.dispatchEvent(new CustomEvent(FAVORITE_ADDED_EVENT));
    const buttons = box.querySelectorAll("button");
    expect(buttons).toHaveLength(3);
    buttons[2].click();
    expect(isSnoozed()).toBe(true);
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

describe("consent notice as a native popover", () => {
  let uninstall;
  beforeEach(() => {
    uninstall = installPopoverPolyfill();
    document.body.innerHTML = '<div id="c"></div>';
    initConsent(document.getElementById("c"));
  });
  afterEach(() => uninstall());

  it("is a non-modal popover=manual that opens after the first favorite and closes without leaving residue", () => {
    const box = document.getElementById("c");
    document.dispatchEvent(new CustomEvent(FAVORITE_ADDED_EVENT));
    const section = box.querySelector("section");
    expect(section.getAttribute("popover")).toBe("manual");
    expect(section.matches(":popover-open")).toBe(true);
    expect(box.querySelector("dialog")).toBeNull();
    box.querySelectorAll("button")[2].click();
    expect(box.querySelector("section")).toBeNull();
    expect(document.body.classList.contains("consent-open")).toBe(false);
  });

  it("Escape closes it as not now even if focus is elsewhere, and the listener is removed afterwards", () => {
    document.dispatchEvent(new CustomEvent(FAVORITE_ADDED_EVENT));
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(document.querySelector("#c section")).toBeNull();
    expect(isSnoozed()).toBe(true);
  });

  it("Escape does not close the notice when another handler took it or a menu or dialog is open", () => {
    document.dispatchEvent(new CustomEvent(FAVORITE_ADDED_EVENT));
    const prevented = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    document.body.addEventListener("keydown", (e) => e.preventDefault(), { once: true });
    document.body.dispatchEvent(prevented);
    expect(document.querySelector("#c section")).not.toBeNull();
    const dialog = document.createElement("dialog");
    document.body.append(dialog);
    dialog.showModal();
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(document.querySelector("#c section")).not.toBeNull();
    expect(isSnoozed()).toBe(false);
    dialog.close();
  });
});
