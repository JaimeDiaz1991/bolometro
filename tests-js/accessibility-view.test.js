// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { setLanguage } from "../web/src/i18n.js";
import { paintAccessibility } from "../web/src/accessibility-view.js";
import { ISSUES_URL, MANUAL_REVIEW_URL, STATEMENT_DATE } from "../web/src/shared/accessibility.js";

const es = JSON.parse(readFileSync("web/src/locales/es.json", "utf-8"));
const en = JSON.parse(readFileSync("web/src/locales/en.json", "utf-8"));
let container;

beforeEach(() => {
  setLanguage("es", { storage: null });
  document.body.innerHTML = "<div id='c'></div>";
  container = document.getElementById("c");
});

describe("accessibility statement", () => {
  it("paints headings, partial conformance and the date, without a second h1", () => {
    paintAccessibility(container);
    expect(container.querySelector("h1")).toBeNull();
    const headings = [...container.querySelectorAll("h2")].map((h) => h.textContent);
    expect(headings).toEqual([es.a11yStandardHeading, es.a11yStatusHeading, es.a11yCheckedHeading, es.a11yLimitsHeading, es.a11yContactHeading]);
    expect(container.textContent).toContain("WCAG 2.2");
    expect(container.textContent).toContain(STATEMENT_DATE);
    expect(container.querySelector("#a11y-status").textContent).toBe(es.a11yStatusText);
    expect(es.a11yStatusText).toMatch(/parcial/i);
    expect(container.querySelectorAll("ul li").length).toBeGreaterThanOrEqual(5);
  });

  it("contact is an https link to the issue tracker and never a mailto", () => {
    paintAccessibility(container);
    const hrefs = [...container.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    expect(hrefs).toContain(ISSUES_URL);
    expect(ISSUES_URL).toBe("https://github.com/elbolometro/bolometro/issues/new");
    // BOLO-202: the repo lives in the elbolometro organization
    expect(hrefs).toContain(MANUAL_REVIEW_URL);
    expect(MANUAL_REVIEW_URL).toBe("https://github.com/elbolometro/bolometro/blob/main/docs/accesibilidad-revision-manual.md");
    for (const href of hrefs) {
      expect(href).toMatch(/^https:\/\//);
      expect(href).not.toMatch(/^mailto:/);
    }
    for (const a of container.querySelectorAll("a")) expect(a.getAttribute("rel")).toContain("noopener");
  });

  it("repaints in English without duplicating", () => {
    paintAccessibility(container);
    setLanguage("en", { storage: null });
    paintAccessibility(container);
    expect(container.querySelector("#a11y-status").textContent).toBe(en.a11yStatusText);
    expect(container.querySelectorAll("h2")).toHaveLength(5);
    expect(container.textContent).not.toContain(es.a11yStatusText);
  });

  it("only inserts text, never HTML", () => {
    paintAccessibility(container);
    expect(container.querySelector("script, img, iframe")).toBeNull();
  });
});
