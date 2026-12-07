// /accesibilidad page: accessibility statement (BOLO-96). Text from the locales; nodes are built with textContent only.
import { t } from "./i18n.js";
import { ISSUES_URL, MANUAL_REVIEW_URL, STATEMENT_DATE } from "./shared/accessibility.js";

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children);
  return node;
}

const externalLink = (url, text) => {
  const a = el("a", { href: url, target: "_blank", rel: "noopener noreferrer" }, text);
  return a;
};

const list = (keys) => el("ul", {}, ...keys.map((key) => el("li", {}, t(key))));

export function paintAccessibility(container) {
  container.replaceChildren(el("div", { className: "prose" },
    el("p", {}, t("a11yIntro")),
    el("h2", {}, t("a11yStandardHeading")),
    el("p", {}, t("a11yStandardText")),
    el("h2", {}, t("a11yStatusHeading")),
    el("p", { id: "a11y-status" }, t("a11yStatusText")),
    el("h2", {}, t("a11yCheckedHeading")),
    list(["a11yChecked1", "a11yChecked2", "a11yChecked3"]),
    el("p", {}, externalLink(MANUAL_REVIEW_URL, t("a11yManualLink"))),
    el("h2", {}, t("a11yLimitsHeading")),
    list(["a11yLimit1", "a11yLimit2", "a11yLimit3", "a11yLimit4"]),
    el("h2", {}, t("a11yContactHeading")),
    el("p", {}, t("a11yContactText"), " ", externalLink(ISSUES_URL, t("a11yContactLink"))),
    el("p", {}, t("a11yDate", { date: STATEMENT_DATE })),
  ));
}
