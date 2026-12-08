// Theme colors from the design tokens (BOLO-92) as #rrggbb, for contrast checks: { light, dark } of "--name" -> value.
import { loadTokens, resolveValue } from "../../scripts/build-tokens.mjs";
import { oklchToRgb, parseOklch } from "../../scripts/color.mjs";

const tokens = loadTokens();
const toHex = (value) => {
  const o = parseOklch(value);
  return o ? "#" + oklchToRgb(o).map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("") : value;
};
const vars = (mode) => Object.fromEntries(tokens.map((t) => [`--${t.name}`, toHex(String(resolveValue(tokens, t, mode)))]));

export const light = vars("light");
export const dark = vars("dark");
