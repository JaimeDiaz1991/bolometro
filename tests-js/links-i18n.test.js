// @vitest-environment happy-dom
// In English every internal link (a[data-link]) carries the /en prefix; in Spanish none does (BOLO-72).
import { afterEach, describe, expect, it } from "vitest";
import { setLanguage } from "../web/src/i18n.js";
import { renderBandCard, renderConcertCard, renderDirectory } from "../web/src/render.js";
import { renderSiteFooter } from "../web/src/site-footer.js";

const storage = { getItem: () => null, setItem() {} };
const bands = [{ slug: "los-uno", name: "Los Uno", styles: { primary: "punk" } }];
const styles = [{ slug: "punk", name: { es: "Punk", en: "Punk" } }];
const concert = { slug: "los-uno-vigo-2027-03-01", date: "2027-03-01", time: "21:00", city: "Vigo", venue: "Sala", bandSlug: "los-uno", artist: "Los Uno", source: "https://e.test/a", checked_on: "2026-12-02" };

const internalHrefs = (root) => [...root.querySelectorAll("a[data-link]")].map((a) => a.getAttribute("href"));

afterEach(() => setLanguage("es", { storage }));

describe("internal links per language", () => {
  it.each([["es", ""], ["en", "/en"]])("%s", (lang, prefix) => {
    setLanguage(lang, { storage });
    const root = document.createElement("div");
    const box = document.createElement("div");
    renderConcertCard(box, concert);
    const footer = document.createElement("footer");
    renderSiteFooter(footer, { version: "1", date: "2026-12-01" });
    root.append(renderDirectory(bands, styles), renderBandCard(bands[0], styles), box, footer);
    const hrefs = internalHrefs(root);
    expect(hrefs.length).toBeGreaterThanOrEqual(4);
    for (const href of hrefs) {
      if (prefix) expect(href).toMatch(/^\/en\//);
      else expect(href).not.toMatch(/^\/en/);
    }
    expect(hrefs).toContain(`${prefix}/bands/los-uno`);
    expect(hrefs).toContain(`${prefix}/styles/punk`);
  });
});
