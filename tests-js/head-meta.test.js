// @vitest-environment happy-dom
// Metadata in web/index.html: SEO, social previews, icons and skip link.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const doc = new DOMParser().parseFromString(readFileSync("web/index.html", "utf-8"), "text/html");
const meta = (selector) => doc.head.querySelector(`meta[${selector}]`)?.getAttribute("content");

describe("head metadata", () => {
  it("has a short description", () => {
    const text = meta('name="description"');
    expect(text).toBeTruthy();
    expect(text.length).toBeLessThanOrEqual(160);
  });

  it("has theme-color for light and dark", () => {
    const light = doc.head.querySelector('meta[name="theme-color"][media*="light"]');
    const dark = doc.head.querySelector('meta[name="theme-color"][media*="dark"]');
    expect(light.getAttribute("content")).toBe("#faf7f2");
    expect(dark.getAttribute("content")).toBe("#14110f");
  });

  it("links icons and manifest", () => {
    expect(doc.head.querySelector('link[rel="icon"][type="image/svg+xml"]')).toBeTruthy();
    expect(doc.head.querySelector('link[rel="icon"][type="image/png"]')).toBeTruthy();
    expect(doc.head.querySelector('link[rel="apple-touch-icon"]')).toBeTruthy();
    expect(doc.head.querySelector('link[rel="manifest"]').getAttribute("href")).toBe("/manifest.webmanifest");
  });

  it("has complete Open Graph tags with an absolute https image", () => {
    for (const p of ["title", "description", "type", "url", "image", "image:alt", "site_name", "locale"]) {
      expect(meta(`property="og:${p}"`), `og:${p}`).toBeTruthy();
    }
    expect(meta('property="og:image"')).toMatch(/^https:\/\/.+\/og-image\.png$/);
    expect(meta('property="og:image:width"')).toBe("1200");
    expect(meta('property="og:image:height"')).toBe("630");
  });

  it("puts the brand first in the title, in sync with es.json", () => {
    const es = JSON.parse(readFileSync("web/src/locales/es.json", "utf-8"));
    const en = JSON.parse(readFileSync("web/src/locales/en.json", "utf-8"));
    expect(doc.title).toBe(es.pageTitle);
    expect(es.pageTitle.startsWith("Bol\u00f3metro")).toBe(true);
    expect(en.pageTitle.startsWith("Bol\u00f3metro")).toBe(true);
    expect(meta('property="og:title"')).toBe(es.pageTitle);
    expect(meta('name="twitter:title"')).toBe(es.pageTitle);
  });

  it("has Twitter card tags", () => {
    expect(meta('name="twitter:card"')).toBe("summary_large_image");
    for (const p of ["title", "description", "image", "image:alt"]) {
      expect(meta(`name="twitter:${p}"`), `twitter:${p}`).toBeTruthy();
    }
    expect(meta('name="twitter:image"')).toMatch(/^https:\/\//);
  });

  it("has no inline scripts", () => {
    for (const s of doc.querySelectorAll("script")) expect(s.getAttribute("src")).toBeTruthy();
  });

  it("has the skip link first and a #main target", () => {
    const first = doc.body.querySelector("a[href], button, select, input, [tabindex]");
    expect(first.classList.contains("skip-link")).toBe(true);
    expect(first.getAttribute("href")).toBe("#main");
    expect(doc.querySelector("main#main")).toBeTruthy();
    expect(doc.querySelectorAll("h1")).toHaveLength(1);
  });
});

describe("no hardcoded band", () => {
  it("index.html does not mention any band", () => {
    expect(readFileSync("web/index.html", "utf-8").toLowerCase()).not.toContain("itaca");
  });
  it("nothing in web/ mentions it (outside node_modules and dist)", () => {
    const walk = (d) => readdirSync(d).flatMap((n) => {
      const p = join(d, n);
      return statSync(p).isDirectory() ? walk(p) : [p];
    });
    for (const f of walk("web").filter((p) => /\.(js|json|html|css|webmanifest|svg)$/.test(p))) {
      expect(readFileSync(f, "utf-8").toLowerCase(), f).not.toContain("itaca");
    }
  });
});

describe("source code", () => {
  function files(dir) {
    return readdirSync(dir).flatMap((n) => {
      const p = join(dir, n);
      return statSync(p).isDirectory() ? files(p) : [p];
    });
  }
  it("never uses innerHTML in web/src", () => {
    for (const f of files("web/src").filter((p) => p.endsWith(".js"))) {
      expect(readFileSync(f, "utf-8"), f).not.toMatch(/innerHTML/);
    }
  });
  it("styles the skip link as a 44px target visible on focus", () => {
    const css = readFileSync("web/src/styles.css", "utf-8");
    expect(css).toMatch(/\.skip-link:focus/);
    expect(css).toMatch(/\.skip-link\s*\{[^}]*min-height:\s*44px/);
  });
});
