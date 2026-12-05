import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

describe("BOLO-94 select base-select", () => {
  const css = readFileSync("web/src/styles.css", "utf-8");
  const nocomments = (x) => x.replace(/\/\*[\s\S]*?\*\//g, "");
  it("solo aplica dentro de @supports y estiliza el picker", () => {
    const i = css.indexOf("@supports (appearance: base-select)");
    expect(i).toBeGreaterThan(-1);
    const block = css.slice(i);
    expect(block).toContain("::picker(select)");
    expect(block).toContain("option:disabled");
    // fuera del @supports no hay base-select
    expect(nocomments(css.slice(0, i))).not.toContain("base-select");
  });
});
