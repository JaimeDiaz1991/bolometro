// Generador de CSS desde los tokens (BOLO-92).
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildTokensCss, loadTokens } from "../scripts/build-tokens.mjs";

const tokens = loadTokens();
const css = buildTokensCss(tokens);
const STYLES = readFileSync("web/src/styles.css", "utf8");

describe("buildTokensCss", () => {
  it("wraps everything in @layer tokens with a dark block", () => {
    expect(css).toContain("@layer tokens {");
    expect(css).toContain("@media (prefers-color-scheme: dark)");
    expect(css).toContain("--bg: oklch(");
  });

  it("defines every variable that styles.css uses, with the same names as before", () => {
    const used = new Set([...STYLES.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]));
    // Variables that are not tokens: declared in the CSS itself or set from JS (setProperty)
    const js = readdirSync("web/src").filter((f) => f.endsWith(".js")).map((f) => readFileSync(`web/src/${f}`, "utf8")).join("\n");
    const own = new Set([...STYLES.matchAll(/(--[\w-]+)\s*:/g), ...js.matchAll(/["'`](--[\w-]+)["'`]/g)].map((m) => m[1]));
    const defined = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
    for (const name of used) expect(defined.has(name) || own.has(name), name).toBe(true);
    for (const name of ["--bg", "--space-3", "--radius-pill", "--shadow-md", "--font-display"]) expect(defined.has(name), name).toBe(true);
  });

  it("resolves aliases in both modes (--link follows --accent)", () => {
    const light = css.match(/--accent: ([^;]+);/)[1];
    expect(css).toContain(`--link: ${light};`);
    const dark = css.split("@media (prefers-color-scheme: dark)")[1];
    expect(dark.match(/--accent: ([^;]+);/)[1]).toBe(dark.match(/--link: ([^;]+);/)[1]);
  });

  it("changing a token changes the output", () => {
    const changed = tokens.map((t) => (t.name === "bg" ? { ...t, light: "oklch(0.5 0.1 100)" } : t));
    expect(buildTokensCss(changed)).toContain("--bg: oklch(0.5 0.1 100);");
    expect(buildTokensCss(changed)).not.toBe(css);
  });

  it("rejects duplicated names", () => {
    expect(() => buildTokensCss([...tokens, tokens[0]])).toThrow(/duplicado/);
  });

  it("styles.css imports the generated file and has no manual :root block", () => {
    expect(STYLES).toMatch(/^@layer tokens, base;\s*(\/\*[\s\S]*?\*\/\s*)?@import "\.\/tokens\.generated\.css";/);
    expect(STYLES).not.toMatch(/(^|\n):root\s*\{/);
  });
});
