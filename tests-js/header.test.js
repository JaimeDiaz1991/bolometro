// The page header keeps its brand and heading, carries the SVG logo and has no inline script.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const HTML = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "web/index.html"), "utf8");

describe("index.html header", () => {
  it("has the wordmark as the only h1, with accessible text and a decorative stamp", () => {
    expect(HTML).toMatch(/<h1 class="wordmark-h1"><img class="brand-mark"[^>]*><span class="wordmark" aria-hidden="true">BOL<em>\u00d3<\/em>METRO<\/span>/);
    expect(HTML).toContain('data-i18n="heading"');
    expect(HTML).toMatch(/<p class="stamp" id="stamp" aria-hidden="true"/);
    expect(HTML.match(/<h1\b/g)).toHaveLength(1);
  });

  it("has the segmented language selector with aria-pressed", () => {
    expect(HTML).toContain('id="lang-switch" role="group"');
    expect(HTML).toMatch(/data-lang="en" lang="en" aria-label="EN \(English\)" aria-pressed="false"/);
    expect(HTML).not.toContain("lang-select");
  });

  it("has no inline script", () => {
    const scripts = [...HTML.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
    for (const [, attrs, body] of scripts) {
      expect(attrs).toMatch(/\bsrc=/);
      expect(body.trim()).toBe("");
    }
  });
});
