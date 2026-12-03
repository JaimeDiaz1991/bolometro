// The page header keeps its brand and heading, carries the SVG logo and has no inline script.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const HTML = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "web/index.html"), "utf8");

describe("index.html header", () => {
  it("has the SVG logo, decorative and with fixed size", () => {
    expect(HTML).toMatch(/<img class="brand-logo" src="\/logo\.svg" alt="" width="40" height="40">/);
    expect(existsSync("web/public/logo.svg")).toBe(true);
    expect(HTML).not.toContain("🎸");
  });

  it("sizes the logo in CSS to avoid layout shift", () => {
    const css = readFileSync("web/src/styles.css", "utf8");
    expect(css).toMatch(/\.brand-logo\s*\{[^}]*width:\s*2\.5rem/);
  });

  it("keeps the brand and the translated heading", () => {
    expect(HTML).toContain('class="brand"');
    expect(HTML).toContain('data-i18n="heading"');
  });

  it("has no inline script", () => {
    const scripts = [...HTML.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
    for (const [, attrs, body] of scripts) {
      expect(attrs).toMatch(/\bsrc=/);
      expect(body.trim()).toBe("");
    }
  });
});
