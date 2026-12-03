// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { setLanguage } from "../web/src/i18n.js";
import { renderSiteFooter } from "../web/src/site-footer.js";

const INFO = { version: "1.2.3", date: "2026-12-03" };
let footer;

beforeEach(() => {
  setLanguage("es", { storage: null });
  document.body.innerHTML = '<footer id="site-footer"></footer>';
  footer = document.getElementById("site-footer");
});

const lines = () => [...footer.querySelectorAll("p")].map((p) => p.textContent);

describe("renderSiteFooter", () => {
  it("paints the build date and the version in Spanish", () => {
    renderSiteFooter(footer, INFO);
    expect(lines()).toEqual(["\u00daltima actualizaci\u00f3n: 2026-12-03", "Versi\u00f3n 1.2.3"]);
  });

  it("paints them in English after a language change, without duplicating", () => {
    renderSiteFooter(footer, INFO);
    setLanguage("en", { storage: null });
    renderSiteFooter(footer, INFO);
    expect(lines()).toEqual(["Last updated: 2026-12-03", "Version 1.2.3"]);
  });

  it("only inserts text, never elements", () => {
    renderSiteFooter(footer, { version: "<b>x</b>", date: "<i>y</i>" });
    expect(footer.querySelector("b, i")).toBeNull();
    expect(footer.textContent).toContain("<b>x</b>");
  });

  it("omits the line whose value is missing", () => {
    renderSiteFooter(footer, { version: "1.2.3", date: "" });
    expect(lines()).toEqual(["Versi\u00f3n 1.2.3"]);
    renderSiteFooter(footer, { version: "", date: "2026-12-03" });
    expect(lines()).toEqual(["\u00daltima actualizaci\u00f3n: 2026-12-03"]);
  });

  it("paints nothing when both are missing", () => {
    renderSiteFooter(footer, { version: "", date: "" });
    expect(footer.children).toHaveLength(0);
  });
});
