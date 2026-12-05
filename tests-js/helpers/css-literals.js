// CSS lines with literal colors or px/rem sizes (BOLO-92). Used by the test and the baseline script.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const COLOR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(/i;
// 1px (borders) and 0px are allowed, and so are media/container query lines
const SIZE = /(?<![\w.-])(?:(?:0?\.\d+|[2-9]\d*|1\d+)px|\d*\.?\d+rem)\b/;

export function literalLines(css) {
  const lines = [];
  for (const raw of css.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("/*") || line.startsWith("@media") || line.startsWith("@container") || line.startsWith("@supports")) continue;
    if (COLOR.test(line) || SIZE.test(line.replace(/\/\*.*?\*\//g, ""))) lines.push(line);
  }
  return lines;
}

export function cssFiles(dir = "web/src") {
  return readdirSync(dir).filter((f) => f.endsWith(".css") && !f.endsWith(".generated.css")).sort().map((f) => join(dir, f));
}

export const readCss = (file) => readFileSync(file, "utf8");
