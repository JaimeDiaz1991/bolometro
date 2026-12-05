// WCAG contrast checks on the theme tokens of web/src/styles.css, plus a few structural CSS rules.
import { describe, expect, it } from "vitest";
import { CSS, blockAfter, contrast, mixOklch, parseTokens } from "./helpers/css-tokens.js";

const modes = parseTokens();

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

describe.each(Object.entries(modes))("%s --accent-soft (color-mix in oklch)", (_name, vars) => {
  it("keeps --accent text readable on the mixed hover background", () => {
    const m = CSS.match(/--accent-soft:\s*color-mix\(in oklch,\s*var\(--accent\)\s*(\d+)%,\s*var\(--surface\)\)/);
    expect(m).not.toBeNull();
    const soft = mixOklch(vars["--accent"], vars["--surface"], Number(m[1]));
    expect(contrast(vars["--accent"], soft)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("css rules", () => {
  it("fills the secondary ticket button on hover with readable text", () => {
    expect(CSS).toMatch(/&\.secondary\s*\{[^}]*&:hover\s*\{\s*color:\s*var\(--on-accent\)/);
  });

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
    // BOLO-91: no own fonts (system stack); if added, local only
    for (const m of CSS.matchAll(/url\(\s*["']?([^)"']+)/g)) expect(m[1]).toMatch(/^\/fonts\//);
  });

  it("styles disabled controls with solid colors, not opacity, and a muted text that passes AA", () => {
    const rule = CSS.match(/\.clear-filters:disabled[^{]*\{([^}]*)\}/)[1];
    expect(rule).not.toMatch(/opacity/);
    expect(rule).toContain("var(--text-muted)");
    expect(contrast(modes.light["--text-muted"], modes.light["--surface"])).toBeGreaterThanOrEqual(4.5);
    expect(modes.dark["--surface"]).toBe("#1f1a17");
    expect(contrast(modes.dark["--text-muted"], modes.dark["--surface"])).toBeGreaterThanOrEqual(4.5);
  });
});
