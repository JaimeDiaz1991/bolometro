// Regenera tests-js/tokens-baseline.json (solo para ENCOGERLO tras migrar literales a tokens).
import { writeFileSync } from "node:fs";
import { cssFiles, literalLines, readCss } from "../tests-js/helpers/css-literals.js";

const baseline = Object.fromEntries(cssFiles().map((f) => [f, [...new Set(literalLines(readCss(f)))]]));
writeFileSync("tests-js/tokens-baseline.json", JSON.stringify(baseline, null, 1) + "\n");
console.log(Object.entries(baseline).map(([f, l]) => `${f}: ${l.length}`).join("\n"));
