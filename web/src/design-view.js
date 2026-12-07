// /design page: samples of the design tokens (BOLO-92). The values come from the same JSON that generates the CSS.
// Nodes are built with textContent; the sample is wired with the CSS property --swatch (CSSOM, no inline attributes).
import { t } from "./i18n.js";
import color from "../../tokens/color.tokens.json";
import effect from "../../tokens/effect.tokens.json";
import size from "../../tokens/size.tokens.json";
import typeTokens from "../../tokens/type.tokens.json";
import { flattenTokens } from "./shared/tokens.js";

const TOKENS = [color, size, effect, typeTokens].flatMap((tree) => flattenTokens(tree));

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children);
  return node;
}

// One <li> per token: a visual sample (class) and its name/value
function sample(token, className, swatch) {
  const visual = el("span", { className });
  visual.style.setProperty("--swatch", swatch);
  const alias = token.light.startsWith("{");
  const dark = token.dark !== undefined ? ` / ${t("designDark")}: ${token.dark}` : "";
  return el("li", { className: "design-sample" }, visual, el("code", { textContent: `--${token.name}` }), el("code", { textContent: `${token.light}${alias ? "" : dark}` }));
}

function section(title, tokens, className, swatchOf) {
  const items = tokens.map((token) => {
    const li = sample(token, className, swatchOf(token));
    li.dataset.token = token.name;
    return li;
  });
  return [el("h2", {}, title), el("ul", { className: "design-grid" }, ...items)];
}

// Scale samples carry text to show their size; style inks show their name
function textSample(node) {
  if (node.tagName === "UL") for (const li of node.children) li.firstChild.textContent = "Aa";
  return node;
}

function tintSample(node) {
  if (node.tagName === "UL") for (const li of node.children) li.firstChild.textContent = li.dataset.token.replace("tint-", "");
  return node;
}

export function paintDesign(container) {
  const by = (type) => TOKENS.filter((token) => token.type === type);
  const byPrefix = (prefix) => by("dimension").filter((token) => token.name.startsWith(prefix));
  const fonts = by("fontFamily").map((token) => {
    const li = el("li", { className: "design-sample" }, el("p", { className: "design-font", textContent: "Bol\u00f3metro 0123" }), el("code", { textContent: `--${token.name}` }));
    li.firstChild.style.setProperty("--swatch", token.light);
    li.dataset.token = token.name;
    return li;
  });
  container.replaceChildren(
    el("p", {}, t("designIntro")),
    ...section(t("designColors"), by("color").filter((token) => !token.name.startsWith("tint-")), "design-swatch", (token) => `var(--${token.name})`),
    ...section(t("designStyleTints"), by("color").filter((token) => token.name.startsWith("tint-")), "design-tint", (token) => `var(--${token.name})`).map(tintSample),
    ...section(t("designSpacing"), byPrefix("space-"), "design-space", (token) => `var(--${token.name})`),
    ...section(t("designRadii"), byPrefix("radius-"), "design-radius", (token) => `var(--${token.name})`),
    ...section(t("designSteps"), byPrefix("step-"), "design-step", (token) => `var(--${token.name})`).map(textSample),
    ...section(t("designUtilities"), by("dimension").filter((token) => !/^(space|radius|step)-/.test(token.name)), "design-util", (token) => `var(--${token.name})`),
    el("p", {}, t("designContainers")),
    el("p", {}, t("designDarkNote")),
    ...section(t("designShadows"), by("shadow"), "design-shadow", (token) => `var(--${token.name})`),
    el("h2", {}, t("designTypography")),
    el("ul", { className: "design-grid" }, ...fonts),
    el("h2", {}, t("designBehaviour")),
    el("p", {}, t("designBehaviourText")),
  );
}
