// BOLO-113: desktop layout rules (real geometry is checked by e2e/desktop-layout.spec.js).
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

const css = readFileSync("web/src/styles.css", "utf8");
const rule = (selector) => css.match(new RegExp(`^${selector} \\{[^}]*\\}`, "m"))[0];
const desktop = css.slice(css.indexOf("@container (min-width: 64rem)"));

describe("desktop layout CSS", () => {
  it("body uses the page width token instead of 40rem", () => {
    expect(rule("body")).toContain("max-width: var(--page-max)");
    expect(rule("body")).not.toContain("40rem");
  });
  it("lays out each month in auto-fill columns", () => {
    expect(css).toContain("@container (min-width: 64rem)");
    expect(desktop).toMatch(/\.month-concerts \{[^}]*repeat\(auto-fill, minmax\(min\(100%, var\(--column-min\)\), 1fr\)\)/);
  });
  it("never reorders the list visually", () => {
    expect(desktop).not.toMatch(/(^|[\s;{])order:|column-count|grid-auto-flow: column/);
  });
});
