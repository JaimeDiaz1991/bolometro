// Reads the tokens of web/src/styles.css (BOLO-91): `light-dark(#light, #dark)` pairs in `:root`.
// Returns { light, dark } with each variable value per theme (non-pairs have the same value in both).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const CSS = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "web/src/styles.css"), "utf8");

/** Text between the braces of the block that starts at the first "{" after `start`. */
export function blockAfter(css, start) {
  const open = css.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(open + 1, i);
  }
  throw new Error("Unbalanced braces");
}

// Splits the top-level arguments of light-dark(a, b), respecting nested parentheses
function splitArgs(text) {
  const args = [];
  let depth = 0, from = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")") depth--;
    else if (text[i] === "," && depth === 0) { args.push(text.slice(from, i).trim()); from = i + 1; }
  }
  args.push(text.slice(from).trim());
  return args;
}

export function parseTokens(css = CSS) {
  const block = blockAfter(css, css.search(/(^|\n):root\s*\{/));
  const light = {}, dark = {};
  for (const m of block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    const [, name, raw] = m;
    const value = raw.trim();
    const pair = value.match(/^light-dark\((.*)\)$/s);
    if (pair) {
      const [a, b] = splitArgs(pair[1]);
      light[name] = a; dark[name] = b;
    } else {
      light[name] = dark[name] = value;
    }
  }
  return { light, dark };
}

export function toRgb(hex) {
  let h = hex.replace("#", "");
  if (h.length === 3) h = [...h].map((c) => c + c).join("");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
}

export function luminance(hex) {
  const [r, g, b] = toRgb(hex).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// color-mix(in oklch, a p%, b): sRGB hex -> OKLab -> OKLCH, shorter hue arc, back to hex (for the derived --accent-soft)
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
function toOklch(hex) {
  const [r, g, b] = toRgb(hex).map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), (Math.atan2(B, A) * 180) / Math.PI];
}
function fromOklch([L, C, h]) {
  const A = C * Math.cos((h * Math.PI) / 180), B = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return "#" + rgb.map((c) => Math.round(Math.min(1, Math.max(0, gam(c))) * 255).toString(16).padStart(2, "0")).join("");
}
export function mixOklch(a, b, pctA) {
  const [La, Ca, ha] = toOklch(a), [Lb, Cb, hb] = toOklch(b);
  let dh = hb - ha;
  if (dh > 180) dh -= 360; else if (dh < -180) dh += 360;
  const t = pctA / 100;
  return fromOklch([La * t + Lb * (1 - t), Ca * t + Cb * (1 - t), ha * t + (ha + dh) * (1 - t)]);
}
