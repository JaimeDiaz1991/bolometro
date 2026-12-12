// /privacidad page: what is stored in the browser and what the opt-in analytics measures (BOLO-70). Text nodes only.
import { t } from "./i18n.js";
import { openConsentSettings } from "./consent-banner.js";

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children);
  return node;
}

const list = (keys) => el("ul", {}, ...keys.map((key) => el("li", {}, t(key))));

export function paintPrivacy(container) {
  const prefs = el("button", { type: "button", className: "link-button" }, t("consentSettings"));
  prefs.addEventListener("click", () => openConsentSettings(prefs));
  container.replaceChildren(el("div", { className: "prose" },
    el("p", {}, t("privacyIntro")),
    el("h2", {}, t("privacyLocalHeading")),
    list(["privacyLocal1", "privacyLocal2", "privacyLocal3", "privacyLocal4"]),
    el("h2", {}, t("privacyAnalyticsHeading")),
    el("p", {}, t("privacyAnalyticsText")),
    list(["privacyAnalytics1", "privacyAnalytics2", "privacyAnalytics4", "privacyAnalytics3"]),
    el("h2", {}, t("privacyChoiceHeading")),
    el("p", {}, t("privacyChoiceText")),
    el("p", {}, prefs),
  ));
}
