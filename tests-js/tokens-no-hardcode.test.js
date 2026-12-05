// No new literal colors or sizes outside the tokens (BOLO-92).
// Lines that already existed are in tokens-baseline.json; the list should only shrink.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cssFiles, literalLines, readCss } from "./helpers/css-literals.js";

const baseline = JSON.parse(readFileSync(new URL("./tokens-baseline.json", import.meta.url), "utf8"));

describe("no hardcoded colors or sizes", () => {
  it("the detector finds colors and px/rem but lets 1px and media queries through", () => {
    expect(literalLines("a { color: #fff; }\nb { color: rgb(0 0 0); }\nc { padding: 12px; }\nd { margin: 1rem; }")).toHaveLength(4);
    expect(literalLines("a { border: 1px solid var(--border); }\n@media (min-width: 40rem) {\nb { top: 0; }")).toHaveLength(0);
  });

  it.each(cssFiles())("%s adds no new literals", (file) => {
    const allowed = new Set(baseline[file] ?? []);
    const added = literalLines(readCss(file)).filter((l) => !allowed.has(l));
    expect(added, "use a token (tokens/*.tokens.json) instead of a literal").toEqual([]);
  });

  it("the baseline has no stale lines (remove what you migrated)", () => {
    for (const [file, lines] of Object.entries(baseline)) {
      const current = new Set(literalLines(readCss(file)));
      expect(lines.filter((l) => !current.has(l)), file).toEqual([]);
    }
  });

  it("the generated tokens file is the only place with oklch colors by name", () => {
    for (const file of cssFiles()) expect(readCss(file)).not.toMatch(/--(bg|surface|text|accent|border|focus)\s*:/);
  });
});
