// Architecture of web/src/styles.css (BOLO-91): layers, light-dark tokens, container query, size.
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { CSS } from "./helpers/css-tokens.js";

// Top-level statements: [prelude, body|null]
function topLevel(css) {
  const out = [];
  let depth = 0, start = 0, open = -1;
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, (m) => " ".repeat(m.length));
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (c === "{") { if (depth++ === 0) open = i; }
    else if (c === "}" && --depth === 0) { out.push([clean.slice(start, open).trim(), clean.slice(open + 1, i)]); start = i + 1; }
    else if (c === ";" && depth === 0) { out.push([clean.slice(start, i).trim(), null]); start = i + 1; }
  }
  return out;
}

describe("css architecture", () => {
  const top = topLevel(CSS);

  it("declares the six layers in order on the first statement", () => {
    expect(top[0][0]).toBe("@layer reset, tokens, base, layout, components, utilities");
  });

  it("keeps every rule inside a layer (only @view-transition media and @keyframes outside)", () => {
    for (const [prelude, body] of top.slice(1)) {
      if (/^@layer\s+\w+$/.test(prelude)) continue;
      expect(prelude, prelude).toMatch(/^@media \(prefers-reduced-motion: (no-preference|reduce)\)$/);
      expect(body).toMatch(/@view-transition|^\s*\*\s*\{/);
    }
  });

  it("uses light-dark() with color-scheme and no prefers-color-scheme media", () => {
    expect(CSS).toMatch(/color-scheme:\s*light dark/);
    expect(CSS).toMatch(/light-dark\(/);
    expect(CSS).not.toMatch(/prefers-color-scheme/);
  });

  it("derives non-critical tones with oklch/color-mix", () => {
    expect(CSS).toMatch(/color-mix\(in oklch/);
  });

  it("uses a card container query and no mobile max-width media", () => {
    expect(CSS).toMatch(/container:\s*card\s*\/\s*inline-size/);
    expect(CSS).toMatch(/@container card \(min-width:/);
    expect(CSS).not.toMatch(/@media \(max-width/);
  });

  it("uses native nesting, @scope and fluid clamp() sizes", () => {
    expect(CSS).toMatch(/@scope \(/);
    expect(CSS).toMatch(/&[.:\s]/);
    expect(CSS).toMatch(/font-size:\s*clamp\(/);
  });

  it("has a single global :focus-visible (no repeated per-component outlines)", () => {
    expect(CSS.match(/:focus-visible\s*\{[^}]*outline:\s*3px solid var\(--focus\)/g)).toHaveLength(1);
  });

  it("stays under 15 KB gzip", () => {
    expect(gzipSync(CSS).length).toBeLessThan(15 * 1024);
  });

  it("has no @import and, if there is any @font-face, uses font-display: swap", () => {
    expect(CSS).not.toMatch(/@import/);
    for (const m of CSS.matchAll(/@font-face\s*\{([^}]*)\}/g)) expect(m[1]).toContain("font-display: swap");
  });
});
