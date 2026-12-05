// Design checks for the favorite button and toast (docs/favoritos-diseno.md): sizes, states, motion, contrast.
import { describe, expect, it } from "vitest";
import es from "../web/src/locales/es.json";
import en from "../web/src/locales/en.json";

import { CSS, contrast as ratio, parseTokens } from "./helpers/css-tokens.js";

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
  for (const q of ["(prefers-reduced-motion: no-preference)", "(prefers-reduced-motion: reduce)"])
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
    expect(CSS).toMatch(/(^|\n):focus-visible\s*\{[^}]*outline:\s*3px/); // BOLO-91: one global focus style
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
  const { light, dark } = parseTokens();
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
