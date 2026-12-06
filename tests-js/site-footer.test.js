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

const lines = () => [...footer.querySelectorAll("p")].filter((p) => !p.querySelector("a") && !p.classList.contains("colophon")).map((p) => p.textContent);

describe("renderSiteFooter", () => {
  it("paints the build date and the version in Spanish", () => {
    renderSiteFooter(footer, INFO);
    expect(lines()).toEqual(["Versi\u00f3n publicada el 2026-12-03", "Versi\u00f3n 1.2.3"]);
  });

  it("paints them in English after a language change, without duplicating", () => {
    renderSiteFooter(footer, INFO);
    setLanguage("en", { storage: null });
    renderSiteFooter(footer, INFO);
    expect(lines()).toEqual(["Site deployed: 2026-12-03", "Version 1.2.3"]);
  });

  it("paints the colophon in Anton text (BOLO-107)", () => {
    renderSiteFooter(footer, INFO);
    expect(footer.querySelector(".colophon").textContent).toBe("Bol\u00f3metro \u2014 Impreso en Espa\u00f1a");
  });

  it("shows the data sources and check date when given (BOLO-107)", () => {
    renderSiteFooter(footer, INFO, { sources: ["https://a.example/x", "https://a.example/y", "https://b.example"], updated_on: "2026-12-01" });
    expect(lines()).toContain("Fuentes: a.example, b.example");
    expect(lines()).toContain("Datos revisados: 2026-12-01");
  });

  it("links to the accessibility statement as a client-side route", () => {
    renderSiteFooter(footer, INFO);
    const link = footer.querySelector('a[href="/accesibilidad"]');
    expect(link.textContent).toBe("Accesibilidad");
    expect(link.hasAttribute("data-link")).toBe(true);
    setLanguage("en", { storage: null });
    renderSiteFooter(footer, INFO);
    expect(footer.querySelector('a[href="/en/accesibilidad"]').textContent).toBe("Accessibility");
    expect(footer.querySelectorAll("a")).toHaveLength(3);
    expect(footer.querySelector('a[href="/en/privacidad"]').textContent).toBe("Privacy");
    expect(footer.querySelector("button").textContent).toBe("Analytics preferences");
  });

  it("only inserts text, never elements", () => {
    renderSiteFooter(footer, { version: "<b>x</b>", date: "<i>y</i>" });
    expect(footer.querySelector("b, i, script")).toBeNull();
    expect(footer.textContent).toContain("<b>x</b>");
  });

  it("omits the line whose value is missing", () => {
    renderSiteFooter(footer, { version: "1.2.3", date: "" });
    expect(lines()).toEqual(["Versi\u00f3n 1.2.3"]);
    renderSiteFooter(footer, { version: "", date: "2026-12-03" });
    expect(lines()).toEqual(["Versi\u00f3n publicada el 2026-12-03"]);
  });

  it("paints only the link when both are missing", () => {
    renderSiteFooter(footer, { version: "", date: "" });
    expect(footer.children).toHaveLength(2); // colophon + links
    expect(lines()).toEqual([]);
  });
});
