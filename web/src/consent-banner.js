// Consent banner (Accept / Reject) and the link to change the decision later. Text nodes only.
import { getConsent, setConsent } from "./consent.js";
import { trackVisit } from "./analytics.js";
import { t } from "./i18n.js";

let reopened = false;

const button = (text, onClick, className = "") => {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = text;
  if (className) b.className = className;
  b.addEventListener("click", onClick);
  return b;
};

/** Paints the banner when undecided or reopened, otherwise a small "Analytics preferences" button. */
export function renderConsent(container) {
  const decision = getConsent();
  container.replaceChildren();
  if (decision === null || reopened) {
    const box = document.createElement("section");
    box.className = "consent-banner";
    box.setAttribute("aria-label", t("consentSettings"));
    const text = document.createElement("p");
    text.textContent = t("consentText");
    const buttons = document.createElement("div");
    const choose = (value) => () => {
      setConsent(value);
      reopened = false;
      if (value === "granted") trackVisit();
      renderConsent(container);
      container.querySelector("button")?.focus();
    };
    buttons.append(button(t("consentAccept"), choose("granted")), button(t("consentReject"), choose("denied"), "secondary"));
    box.append(text);
    if (decision !== null) {
      const state = document.createElement("p");
      state.textContent = t(decision === "granted" ? "consentCurrentGranted" : "consentCurrentDenied");
      box.append(state);
    }
    box.append(buttons);
    container.append(box);
    return;
  }
  container.append(button(t("consentSettings"), () => {
    reopened = true;
    renderConsent(container);
    container.querySelector("button")?.focus();
  }, "link-button"));
}
