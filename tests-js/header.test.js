// The page header keeps its brand and heading, carries the guitar logo and has no inline script.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const HTML = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "web/index.html"), "utf8");

describe("index.html header", () => {
  it("has the guitar logo hidden from assistive technology", () => {
    expect(HTML).toMatch(/<span class="brand-logo" aria-hidden="true">🎸<\/span>/);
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
