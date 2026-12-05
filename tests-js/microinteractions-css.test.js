import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../web/src/styles.css", import.meta.url), "utf8");

// Devuelve el cuerpo de cada bloque que empieza por `header` (conteo de llaves)
function blocks(header) {
  const out = [];
  let i = css.indexOf(header);
  while (i !== -1) {
    const start = css.indexOf("{", i);
    let depth = 0, j = start;
    do { if (css[j] === "{") depth++; else if (css[j] === "}") depth--; j++; } while (depth > 0);
    out.push(css.slice(start + 1, j - 1));
    i = css.indexOf(header, j);
  }
  return out;
}
const NO_PREF = "@media (prefers-reduced-motion: no-preference)";
const outside = (re) => {
  let rest = css;
  for (const b of blocks(NO_PREF)) rest = rest.replace(b, "");
  return re.test(rest);
};

describe("microinteracciones CSS (BOLO-101)", () => {
  it("animation-timeline solo con no-preference y @supports", () => {
    expect(outside(/animation-timeline/)).toBe(false);
    for (const b of blocks(NO_PREF)) {
      let rest = b;
      for (const s of blocks("@supports")) rest = rest.replace(s, "");
      // el bloque @supports ya se ha quitado; la cabecera restante no cuenta
      expect(rest.replace(/@supports \(animation-timeline[^{]*/g, "")).not.toMatch(/animation-timeline/);
    }
  });
  it("@starting-style y allow-discrete solo con no-preference", () => {
    expect(outside(/@starting-style|allow-discrete/)).toBe(false);
    expect(css).toMatch(/@starting-style/);
  });
  it("existen los selectores esperados", () => {
    for (const s of [".month-heading", "animation-timeline: view()", ".actions-menu[popover]", ".toast[popover]", ".consent-banner[popover]", ".share-dialog", ".fav-pop"]) expect(css).toContain(s);
  });
  it("los keyframes no tocan layout", () => {
    const [concert] = blocks("@keyframes concert-in");
    expect(concert).toMatch(/opacity/);
    expect(concert).not.toMatch(/height|padding|margin|top|transform/);
    const [month] = blocks("@keyframes month-stuck");
    expect(month).toMatch(/box-shadow/);
    expect(month).not.toMatch(/height|padding|margin|top/);
  });
  it("se mantiene la regla reduce con animation: none", () => {
    expect(blocks("@media (prefers-reduced-motion: reduce)").join("")).toMatch(/animation: none/);
  });
  it("opacity:0 de popovers solo bajo @supports selector(:popover-open)", () => {
    const sup = blocks("@supports selector(:popover-open)").join("");
    expect(sup).toMatch(/\.actions-menu\[popover\][^{]*\{\s*opacity: 0/);
    expect(sup).toContain("[data-popover-open]");
    let rest = css;
    for (const b of blocks("@supports selector(:popover-open)")) rest = rest.replace(b, "");
    expect(rest).not.toMatch(/\[popover\][^{}]*\{[^}]*opacity: 0/);
  });
});
