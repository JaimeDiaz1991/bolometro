// WCAG contrast checks on the theme tokens of web/src/styles.css, plus a few structural CSS rules.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const CSS = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "web/src/styles.css"), "utf8");

// Returns the text between the braces of the block that starts at the first "{" after `start`
function blockAfter(css, start) {
  const open = css.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(open + 1, i);
  }
  throw new Error("Unbalanced braces");
}

function parseVars(block) {
  const vars = {};
  for (const m of block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) vars[m[1]] = m[2].trim();
  return vars;
}

function toRgb(hex) {
  let h = hex.replace("#", "");
  if (h.length === 3) h = [...h].map((c) => c + c).join("");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
}

function luminance(hex) {
  const [r, g, b] = toRgb(hex).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const light = parseVars(blockAfter(CSS, CSS.search(/(^|\n):root\s*\{/)));
const darkMedia = CSS.indexOf("@media (prefers-color-scheme: dark)");
const darkOverrides = parseVars(blockAfter(CSS, CSS.indexOf(":root", darkMedia)));
const modes = { light, dark: { ...light, ...darkOverrides } };

const COLOR_VARS = ["--bg", "--surface", "--surface-next", "--text", "--text-muted", "--border",
  "--accent", "--on-accent", "--link", "--focus"];
// [foreground, background, minimum ratio]
const PAIRS = [
  ["--text", "--bg", 4.5], ["--text", "--surface", 4.5], ["--text", "--surface-next", 4.5],
  ["--text-muted", "--bg", 4.5], ["--text-muted", "--surface", 4.5],
  ["--accent", "--bg", 4.5], ["--accent", "--surface", 4.5], ["--accent", "--surface-next", 4.5],
  ["--link", "--bg", 4.5], ["--link", "--surface", 4.5],
  ["--on-accent", "--accent", 4.5],
  ["--focus", "--bg", 3], ["--focus", "--surface", 3], ["--focus", "--surface-next", 3],
  ["--border", "--bg", 3], ["--accent", "--bg", 3],
];

describe("contrast helpers", () => {
  it("gives 21 for black on white and 1 for equal colors", () => {
    expect(contrast("#000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#336699", "#336699")).toBeCloseTo(1, 5);
  });
});

describe.each(Object.entries(modes))("%s theme", (_name, vars) => {
  it("defines every required color as an opaque hex", () => {
    for (const name of COLOR_VARS) expect(vars[name], name).toMatch(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  });

  it.each(PAIRS)("%s on %s is at least %s:1", (fg, bg, min) => {
    expect(contrast(vars[fg], vars[bg])).toBeGreaterThanOrEqual(min);
  });

  it("defines spacing, radius, shadow and font tokens", () => {
    for (const name of ["--space-1", "--space-5", "--radius-sm", "--radius-md", "--radius-pill",
      "--shadow-sm", "--shadow-md", "--font-body", "--font-display"]) expect(vars[name], name).toBeTruthy();
  });
});

describe("css rules", () => {
  it("has a global focus-visible outline of at least 2px", () => {
    const m = CSS.match(/(^|\n):focus-visible\s*\{[^}]*outline:\s*(\d+)px/);
    expect(m).not.toBeNull();
    expect(Number(m[2])).toBeGreaterThanOrEqual(2);
  });

  it("keeps every transition and animation inside a reduced-motion media query", () => {
    const allowed = [];
    for (const m of CSS.matchAll(/@media \(prefers-reduced-motion: (no-preference|reduce)\)/g)) {
      const start = m.index + m[0].length - 1;
      allowed.push([m.index, start + blockAfter(CSS, m.index).length + 2]);
    }
    const uses = [...CSS.matchAll(/\b(transition|animation)\s*:/g)];
    expect(uses.length).toBeGreaterThan(0);
    for (const u of uses) {
      const inside = allowed.some(([a, b]) => u.index > a && u.index < b);
      expect(inside, `declaration at ${u.index}`).toBe(true);
    }
    expect(CSS).toMatch(/prefers-reduced-motion: reduce/);
  });

  it("loads no remote resources", () => {
    expect(CSS).not.toMatch(/@import/);
    expect(CSS).not.toMatch(/url\(\s*["']?http/);
    expect(CSS).not.toMatch(/@font-face/);
  });

  it("styles disabled controls with solid colors, not opacity, and a muted text that passes AA", () => {
    const rule = CSS.match(/\.clear-filters:disabled[^{]*\{([^}]*)\}/)[1];
    expect(rule).not.toMatch(/opacity/);
    expect(rule).toContain("var(--text-muted)");
    const light = parseVars(blockAfter(CSS, CSS.indexOf(":root")));
    expect(contrast(light["--text-muted"], light["--surface"])).toBeGreaterThanOrEqual(4.5);
    const dark = { ...light, ...parseVars(blockAfter(CSS, CSS.indexOf(":root", CSS.indexOf("prefers-color-scheme: dark")))) };
    expect(dark["--surface"]).toBe("#1f1a17");
    expect(contrast(dark["--text-muted"], dark["--surface"])).toBeGreaterThanOrEqual(4.5);
  });
});
