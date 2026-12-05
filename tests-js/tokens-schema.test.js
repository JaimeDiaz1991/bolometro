// Esquema de los tokens DTCG (BOLO-92): tipos, oklch, alias y modos claro/oscuro.
import { describe, expect, it } from "vitest";
import { flattenTokens, loadTokens, resolveValue } from "../scripts/build-tokens.mjs";
import { oklchToRgb, parseOklch } from "../scripts/color.mjs";

const tokens = loadTokens();
const hex = (value) => "#" + oklchToRgb(parseOklch(value)).map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("");
const OKLCH_ANYWHERE = /oklch\(\s*[\d.]+\s+[\d.]+\s+[\d.]+\s*(\/\s*[\d.]+\s*)?\)/;

describe("tokens/*.tokens.json", () => {
  it("every token has $type, $value and a unique variable name", () => {
    expect(tokens.length).toBeGreaterThanOrEqual(20);
    for (const t of tokens) {
      expect(t.type, t.path).toBeTruthy();
      expect(t.light, t.path).toBeTruthy();
    }
    expect(new Set(tokens.map((t) => t.name)).size).toBe(tokens.length);
  });

  it("colors are oklch strings (or aliases) in both modes; shadows use oklch too", () => {
    for (const t of tokens.filter((x) => x.type === "color")) {
      for (const v of [t.light, t.dark].filter(Boolean)) expect(v, t.path).toMatch(/^(oklch\(.*\)|\{[\w.-]+\})$/);
      if (!t.light.startsWith("{")) expect(parseOklch(t.light), t.path).not.toBeNull();
    }
    for (const t of tokens.filter((x) => x.type === "shadow")) expect(`${t.light} ${t.dark}`, t.path).toMatch(OKLCH_ANYWHERE);
  });

  it("has no broken aliases", () => {
    for (const t of tokens) for (const mode of ["light", "dark"]) expect(() => resolveValue(tokens, t, mode), t.path).not.toThrow();
    const broken = [{ path: "a.x", name: "x", light: "{a.nope}" }];
    expect(() => resolveValue(broken, broken[0], "light")).toThrow(/roto/);
    const loop = [{ path: "a.x", name: "x", light: "{a.y}" }, { path: "a.y", name: "y", light: "{a.x}" }];
    expect(() => resolveValue(loop, loop[0], "light")).toThrow(/circular/);
  });

  it("light and dark cover the same colors and shadows", () => {
    for (const t of tokens.filter((x) => x.type === "color" || x.type === "shadow")) {
      const alias = t.light.startsWith("{");
      expect(alias || t.dark !== undefined, `${t.path} needs a dark value`).toBe(true);
    }
  });

  it("keeps the names of the previous custom properties", () => {
    const names = tokens.map((t) => t.name);
    for (const n of ["bg", "surface", "surface-next", "text", "text-muted", "border", "accent", "on-accent", "link", "focus",
      "space-1", "space-2", "space-3", "space-4", "space-5", "radius-sm", "radius-md", "radius-pill",
      "shadow-sm", "shadow-md", "font-body", "font-display"]) expect(names).toContain(n);
  });

  it("oklch values reproduce the original hex colors", () => {
    const by = Object.fromEntries(tokens.map((t) => [t.name, t]));
    const light = { bg: "#faf7f2", surface: "#ffffff", "surface-next": "#fdeee3", text: "#1f1b16", "text-muted": "#5c534a", border: "#8a7f74", accent: "#b93c0a", "on-accent": "#ffffff", focus: "#1d4ed8" };
    const dark = { bg: "#14110f", surface: "#1f1a17", "surface-next": "#2b211b", text: "#f3ede6", "text-muted": "#b8ada2", border: "#8d8277", accent: "#ff9a52", "on-accent": "#14110f", focus: "#7db4ff" };
    for (const [k, v] of Object.entries(light)) expect(hex(by[k].light), k).toBe(v);
    for (const [k, v] of Object.entries(dark)) expect(hex(by[k].dark), k).toBe(v);
  });

  it("flattenTokens ignores $-keys and walks nested groups", () => {
    const flat = flattenTokens({ $description: "x", g: { sub: { a: { $type: "color", $value: "oklch(1 0 0)" } } } });
    expect(flat.map((t) => t.path)).toEqual(["g.sub.a"]);
  });
});
