// Design checks for the favorite button and toast (docs/favoritos-diseno.md): sizes, states, motion, contrast.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import es from "../web/src/locales/es.json";
import en from "../web/src/locales/en.json";

const CSS = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "web/src/styles.css"), "utf8");

const vars = (block) => Object.fromEntries([...block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
const lum = (hex) => {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// Block of "@media (...) {" (balanced braces)
function mediaBlocks(query) {
  const out = [];
  let from = 0;
  while ((from = CSS.indexOf(`@media ${query}`, from)) !== -1) {
    const open = CSS.indexOf("{", from);
    let depth = 0, i = open;
    for (; i < CSS.length; i++) {
      if (CSS[i] === "{") depth++;
      if (CSS[i] === "}" && --depth === 0) break;
    }
    out.push(CSS.slice(open + 1, i));
    from = i;
  }
  return out;
}
const withoutMedia = () => {
  let css = CSS;
  for (const q of ["(prefers-reduced-motion: no-preference)", "(prefers-reduced-motion: reduce)", "(prefers-color-scheme: dark)"])
    for (const b of mediaBlocks(q)) css = css.replace(b, "");
  return css;
};

describe("favorite button CSS", () => {
  it("keeps a 44px touch target", () => {
    expect(CSS).toMatch(/\.fav\s*\{[^}]*min-width:\s*44px;\s*min-height:\s*44px/);
  });
  it("has hover, focus-visible and error states", () => {
    expect(CSS).toMatch(/\.fav:hover/);
    expect(CSS).toMatch(/\.fav-on:hover/);
    expect(CSS).toMatch(/\.fav:focus-visible/);
    expect(CSS).toMatch(/\.fav\.fav-error/);
  });
  it("only animates under prefers-reduced-motion: no-preference", () => {
    const outside = withoutMedia();
    for (const m of outside.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
      if (/\.fav|\.toast/.test(m[1])) expect(m[2], m[1]).not.toMatch(/animation|transition/);
    }
    const motion = mediaBlocks("(prefers-reduced-motion: no-preference)").join("\n");
    expect(motion).toMatch(/fav-pop/);
    expect(motion).toMatch(/\.toast/);
  });
  it("keeps the toast clear of the safe area on mobile", () => {
    expect(CSS).toMatch(/\.toast\s*\{[^}]*safe-area-inset-bottom/);
  });
});

describe("favorite colour contrast", () => {
  const light = vars(CSS.slice(CSS.indexOf(":root"), CSS.indexOf("}", CSS.indexOf(":root"))));
  const dark = { ...light, ...vars(mediaBlocks("(prefers-color-scheme: dark)")[0]) };
  for (const [name, t] of [["light", light], ["dark", dark]]) {
    it(`${name}: icon, text and border ratios`, () => {
      expect(ratio(t["--accent"], t["--bg"])).toBeGreaterThanOrEqual(4.5);
      expect(ratio(t["--accent"], t["--surface"])).toBeGreaterThanOrEqual(4.5);
      expect(ratio(t["--on-accent"], t["--accent"])).toBeGreaterThanOrEqual(4.5);
      expect(ratio(t["--text-muted"], t["--bg"])).toBeGreaterThanOrEqual(4.5);
      expect(ratio(t["--border"], t["--bg"])).toBeGreaterThanOrEqual(3);
      expect(ratio(t["--focus"], t["--bg"])).toBeGreaterThanOrEqual(3);
    });
  }
});

describe("favorites locales", () => {
  it("has the same favorites keys in es and en", () => {
    const keys = (o) => Object.keys(o).filter((k) => /avorit|undo/i.test(k)).sort();
    expect(keys(en)).toEqual(keys(es));
  });
  it("uses the ticket wording for the empty favorites list", () => {
    expect(es.noConcertsFavorites).toBe("Tus grupos favoritos no tienen conciertos pr\u00f3ximos.");
    expect(en.noConcertsFavorites).toBe("Your favorite bands have no upcoming concerts.");
  });
});
