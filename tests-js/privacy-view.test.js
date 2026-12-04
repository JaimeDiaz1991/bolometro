// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { setLanguage } from "../web/src/i18n.js";
import { paintPrivacy } from "../web/src/privacy-view.js";
import { initConsent } from "../web/src/consent-banner.js";

beforeEach(() => {
  localStorage.clear();
  setLanguage("es", { storage: null });
  document.body.innerHTML = '<div id="c"></div><div id="p"></div>';
  initConsent(document.getElementById("c"));
});

describe("privacy page", () => {
  it("paints headings and lists and lets the user open the preferences", () => {
    const box = document.getElementById("p");
    paintPrivacy(box);
    expect(box.querySelector("h2").textContent).toBe("En tu navegador");
    expect(box.querySelectorAll("li").length).toBeGreaterThan(3);
    box.querySelector("button").click();
    expect(document.querySelector("#c .consent-banner")).not.toBeNull();
  });
});
