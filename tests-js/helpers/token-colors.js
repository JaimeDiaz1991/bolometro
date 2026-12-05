// Theme colors from the design tokens (BOLO-92) as #rrggbb, for contrast checks: { light, dark } of "--name" -> value.
import { buildTokensCss, loadTokens } from "../../scripts/build-tokens.mjs";
import { oklchToRgb, parseOklch } from "../../scripts/color.mjs";

const css = buildTokensCss(loadTokens());
const toHex = (value) => {
  const o = parseOklch(value);
  return o ? "#" + oklchToRgb(o).map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("") : value;
};
const vars = (block) => Object.fromEntries([...block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], toHex(m[2].trim())]));
const [lightPart, darkPart] = css.split("@media (prefers-color-scheme: dark)");

export const light = vars(lightPart);
export const dark = { ...light, ...vars(darkPart) };
