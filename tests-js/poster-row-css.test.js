// BOLO-108: key CSS rules of the poster list
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../web/src/styles.css", import.meta.url), "utf8");
const tokens = readFileSync(new URL("../tokens/size.tokens.json", import.meta.url), "utf8");

describe("poster 3/7 in CSS", () => {
  it("wide row through a container query at 560px", () => {
    expect(css).toMatch(/@container \(min-width: 560px\)/);
    expect(css).toMatch(/@container \(max-width: 559px\)/);
  });
  it("month heading sticky below the search bar", () => {
    expect(css).toMatch(/\.month-heading\s*\{[^}]*position: sticky; top: var\(--search-bar-h\)/);
  });
  it("48px touch targets", () => {
    expect(tokens).toMatch(/"target"[\s\S]*?"3rem"/);
    expect(css).toMatch(/\.more-actions \{ min-width: var\(--target\); min-height: var\(--target\)/);
  });
  it("no inline style in the code", () => {
    expect(readFileSync(new URL("../web/src/actions-menu.js", import.meta.url), "utf8")).not.toMatch(/style\s*:/);
  });
});
