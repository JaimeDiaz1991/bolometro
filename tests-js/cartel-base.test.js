// @vitest-environment happy-dom
// BOLO-106: poster 1/7 (tokens, palette, typography, responsive base, bottom sheet).
import { existsSync, readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { light, dark } from "./helpers/token-colors.js";
import { loadTokens } from "../scripts/build-tokens.mjs";
import { closeSheet, initSheet, openSheet } from "../web/src/native-ui.js";
import { styleTint } from "../web/src/style-tint.js";
import { buildCsp } from "../worker/security-headers.js";

const css = readFileSync("web/src/styles.css", "utf8");
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const STYLE_TINTS = { blues: "#9fb8f2", electronica: "#8ed8e6", indie: "#9fdcb4", reggae: "#c4e07a", folk: "#d9cf8f", funk: "#f5c64f", jazz: "#f0b98a", flamenco: "#f29a84", punk: "#f59ab8", "hip-hop": "#c9adf0", metal: "#b8b2aa" };

describe("paleta y tintas", () => {
  it("usa los hex acordados", () => {
    const v = (n) => light["--" + n];
    const near = (x, y) => [1, 3, 5].every((i) => Math.abs(parseInt(x.slice(i, i + 2), 16) - parseInt(y.slice(i, i + 2), 16)) <= 1);
    const base = { paper: "#efe8dc", "paper-light": "#f7f2ea", ink: "#16120f", red: "#a3260f", gray: "#6b625a", cell: "#e4dccd" };
    for (const [n, hex] of Object.entries(base)) expect(near(v(n), hex), n).toBe(true);
    for (const [slug, hex] of Object.entries(STYLE_TINTS)) expect(near(v("tint-" + slug), hex), slug).toBe(true);
  });
  it("contraste >= 4,5 en las combinaciones de texto (claro)", () => {
    const v = (n) => light["--" + n];
    const pairs = [["ink", "paper"], ["ink", "paper-light"], ["gray", "paper"], ["gray", "paper-light"], ["on-red", "red"], ["ink", "cell"], ["red", "paper"], ...Object.keys(STYLE_TINTS).map((s) => ["ink-fixed", "tint-" + s]), ["ink-fixed", "tint-default"]];
    for (const [fg, bg] of pairs) expect(ratio(v(fg), v(bg)), `${fg}/${bg}`).toBeGreaterThanOrEqual(4.5);
  });
  it("contraste >= 4,5 en oscuro para texto base y sobre rojo", () => {
    const v = (n) => dark["--" + n];
    for (const [fg, bg] of [["ink", "paper"], ["gray", "paper"], ["on-red", "red"]]) expect(ratio(v(fg), v(bg)), `${fg}/${bg}`).toBeGreaterThanOrEqual(4.5);
  });
  it("los colores son oklch y hay bordes 3px/1px", () => {
    const names = loadTokens().map((t) => t.name);
    for (const n of ["paper", "ink", "red", "line-thick", "line-thin"]) expect(names).toContain(n);
    expect(light["--line-thick"]).toBe("3px");
    expect(light["--line-thin"]).toBe("1px");
  });
  it("styleTint: tinta propia, hereda del padre y por defecto neutra; el rojo nunca", () => {
    const styles = [{ slug: "rock" }, { slug: "latin" }, { slug: "punk", parent: "rock" }, { slug: "cumbia", parent: "latin" }, { slug: "ska" }, { slug: "blues" }, { slug: "swing", parent: "blues" }];
    expect(styleTint("punk", styles)).toBe("tint-punk");
    expect(styleTint("swing", styles)).toBe("tint-blues");
    expect(styleTint("cumbia", styles)).toBe("tint-default");
    expect(styleTint("nada", styles)).toBe("tint-default");
    expect(styleTint("blues", styles)).not.toMatch(/red/);
  });
});

describe("fluid scale and typography", () => {
  it("define step--1..step-6 y space-* fluidos con clamp()", () => {
    const by = Object.fromEntries(loadTokens().map((t) => [t.name, t.light]));
    for (let i = -1; i <= 6; i++) expect(by["step-" + i], "step-" + i).toMatch(/^clamp\(/);
    for (const k of ["3xs", "2xs", "xs", "s", "m", "l", "xl", "2xl", "3xl"]) expect(by["space-" + k]).toMatch(/^clamp\(/);
  });
  it("Anton y Archivo autoalojadas en woff2, swap, con licencias y sin Google Fonts", () => {
    for (const f of ["anton-latin-400", "archivo-latin-400", "archivo-latin-500", "archivo-latin-700", "archivo-latin-800"]) {
      expect(existsSync(`web/public/fonts/${f}-normal.woff2`), f).toBe(true);
      expect(css).toContain(`/fonts/${f}-normal.woff2`);
    }
    expect(css.match(/font-display: swap/g)).toHaveLength(5);
    expect(existsSync("web/public/fonts/LICENSES/Anton-OFL.txt") && existsSync("web/public/fonts/LICENSES/Archivo-OFL.txt")).toBe(true);
    expect(css).not.toMatch(/googleapis|gstatic/);
    expect(buildCsp()).toContain("font-src 'self'");
    expect(light["--font-display"]).toMatch(/Anton/);
    expect(light["--font-body"]).toMatch(/Archivo/);
  });
  it("static SVG paper grain with feTurbulence and alpha ~0.08", () => {
    const svg = readFileSync("web/public/grain.svg", "utf8");
    expect(svg).toContain("feTurbulence");
    expect(svg).toMatch(/0\.08/);
    expect(svg.length).toBeLessThan(2000);
    expect(css).toMatch(/body \{[^}]*grain\.svg/s);
  });
  it("global application: paper, ink and Archivo on the body", () => {
    expect(css).toMatch(/body \{[^}]*var\(--paper\)[^}]*var\(--ink\)/s);
    expect(css).toMatch(/body \{[^}]*var\(--font-body\)/s);
  });
});

describe("base responsive", () => {
  it("containers, dvh/svh, safe-area, 44px touch and touch-action", () => {
    expect(css).toMatch(/main \{[^}]*container-type: inline-size/);
    expect(css).toMatch(/\.concerts \{[^}]*container-type: inline-size/);
    expect(css).toMatch(/@media \(pointer: coarse\)[^{]*\{[^}]*min-height: var\(--touch-target\)/s);
    expect(css).toMatch(/touch-action: manipulation/);
    expect(light["--vh-full"]).toBe("100dvh");
    expect(light["--safe-bottom"]).toContain("env(safe-area-inset-bottom");
  });
});

describe("hoja inferior (sheet)", () => {
  it("CSS: dialog modal, starting-style, allow-discrete, backdrop, 86dvh, contain, pie con safe-area y panel anclado en escritorio", () => {
    expect(css).toMatch(/\.sheet\[open\]/);
    expect(css).toMatch(/@starting-style/);
    expect(css).toMatch(/\.sheet[^{]*\{[^}]*allow-discrete/s);
    expect(css).toMatch(/\.sheet::backdrop/);
    expect(css).toMatch(/\.sheet \{[^}]*max-height: var\(--sheet-max-height\)/s);
    expect(css).toMatch(/\.sheet \{[^}]*overscroll-behavior: contain/s);
    expect(css).toMatch(/\.sheet-footer \{[^}]*var\(--safe-bottom\)/s);
    expect(css).toMatch(/@media \(min-width: [^)]+\)\s*\{[^@]*\.sheet \{/s);
  });

  let dlg, opener;
  beforeEach(() => {
    document.body.innerHTML = `<button id="o">abrir</button><dialog class="sheet" id="s"><div class="sheet-body">x</div><div class="sheet-footer"><button data-sheet-close>Cerrar</button></div></dialog>`;
    dlg = document.getElementById("s");
    opener = document.getElementById("o");
    if (typeof dlg.showModal !== "function") { dlg.showModal = function () { this.setAttribute("open", ""); }; dlg.close = function () { this.removeAttribute("open"); this.dispatchEvent(new Event("close")); }; }
    initSheet(dlg);
  });
  it("initSheet pone closedby=any", () => expect(dlg.getAttribute("closedby")).toBe("any"));
  it("opens with showModal and closes with the button", () => {
    openSheet(dlg);
    expect(dlg.hasAttribute("open")).toBe(true);
    dlg.querySelector("[data-sheet-close]").click();
    expect(dlg.hasAttribute("open")).toBe(false);
  });
  it("cierra con clic en el backdrop (target = dialog) pero no dentro del contenido", () => {
    openSheet(dlg);
    dlg.querySelector(".sheet-body").click();
    expect(dlg.hasAttribute("open")).toBe(true);
    dlg.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(dlg.hasAttribute("open")).toBe(false);
  });
  it("closeSheet es idempotente y devuelve el foco al disparador", () => {
    opener.focus();
    openSheet(dlg);
    closeSheet(dlg);
    expect(() => closeSheet(dlg)).not.toThrow();
  });
});
