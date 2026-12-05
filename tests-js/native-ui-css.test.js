import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../web/src/styles.css", import.meta.url), "utf8");
const menuJs = readFileSync(new URL("../web/src/actions-menu.js", import.meta.url), "utf8");
const renderJs = readFileSync(new URL("../web/src/render.js", import.meta.url), "utf8");

describe("native UI (BOLO-93)", () => {
  it("anchors each menu to its own button by CSS, with a fallback and no inline style (CSP)", () => {
    expect(css).toMatch(/@supports \(anchor-scope: --menu\)/);
    expect(css).toMatch(/\.actions-wrap \{ anchor-scope: --menu; \}/);
    expect(css).toMatch(/position-try-fallbacks/);
    expect(menuJs + renderJs).not.toMatch(/["']style["']|\.style\./);
  });
  it("closed popovers stay hidden even with display set by the author", () => {
    for (const sel of [".actions-menu[popover]:not(:popover-open)", ".toast[popover]:not(:popover-open)"]) expect(css).toContain(sel);
  });
});
