// CSS architecture (BOLO-91): layers, light-dark() theme and size budget.
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { buildTokensCss, loadTokens } from "../scripts/build-tokens.mjs";

const STYLES = readFileSync("web/src/styles.css", "utf8");
const TOKENS = buildTokensCss(loadTokens());
const bare = STYLES.replace(/\/\*[\s\S]*?\*\//g, "");

/** Headers of top-level blocks and statements. */
function topLevel(css) {
  const heads = [];
  let depth = 0;
  let head = "";
  for (const ch of css) {
    if (ch === "{") {
      if (depth++ === 0) heads.push(head.trim());
      head = "";
    } else if (ch === "}") {
      depth--;
      head = "";
    } else if (depth === 0) {
      if (ch === ";") {
        heads.push(head.trim());
        head = "";
      } else head += ch;
    }
  }
  return heads;
}

describe("CSS architecture", () => {
  it("declares the six layers first, in order", () => {
    expect(STYLES.split("\n")[0]).toBe("@layer reset, tokens, base, layout, components, utilities;");
  });

  it("leaves nothing unlayered except fonts and view transitions", () => {
    const allowed = /^(@layer [\w, ]+|@import .*|@font-face|@media \(prefers-reduced-motion: no-preference\))$/;
    const heads = topLevel(bare);
    for (const head of heads) expect(head).toMatch(allowed);
    expect(heads.filter((h) => h.startsWith("@media"))).toHaveLength(1);
  });

  it("keeps [hidden] in the reset layer", () => {
    expect(bare).toMatch(/@layer reset \{[^@]*\[hidden\] \{ display: none !important; \}\s*\}/);
  });

  it("themes the tokens with light-dark()", () => {
    expect(TOKENS).toContain("@layer tokens {");
    expect(TOKENS).toContain("light-dark(");
    expect(TOKENS).not.toContain("prefers-color-scheme");
  });

  it("stays under 15 KB gzipped", () => {
    expect(gzipSync(STYLES + TOKENS).length).toBeLessThan(15 * 1024);
  });
});
