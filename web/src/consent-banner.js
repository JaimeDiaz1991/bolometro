// Compact analytics notice. It is NOT shown on load: it appears the first time the user marks a favorite
// (event "bolometro:favorite-added") if there is no decision and it was not closed recently.
// Closing it = "not for now" (waiting time in consent.js). The decision can be changed later from the footer.
import { getConsent, isSnoozed, needsReconsent, setConsent, snooze } from "./consent.js";
import { trackVisit } from "./analytics.js";
import { startVitals } from "./vitals.js";
import { localHref, t } from "./i18n.js";
import { PRIVACY_PATH } from "./shared/paths.ts";
import { closePopover, initPopover, openPopover, overlayOpen } from "./native-ui.js";

export const FAVORITE_ADDED_EVENT = "bolometro:favorite-added";

let box = null;
let open = false;
let trigger = null;
let observer = null;
let escape = null;
// A manual popover is not closed by Escape: listen only while the notice is open
// ... and it yields Escape to whatever else handled it or is open on top (menu, dialog)
const onKey = (event) => {
  if (event.defaultPrevented || overlayOpen()) return;
  escape?.(event);
};

// Reserve exactly the notice height (page padding and toast offset), not a fixed guess
function reserveSpace(section) {
  const apply = () => {
    const h = section.offsetHeight;
    if (h) document.documentElement.style.setProperty("--consent-h", `${h + 24}px`);
  };
  apply();
  if (typeof ResizeObserver === "function") {
    observer = new ResizeObserver(apply);
    observer.observe(section);
  }
}

const button = (text, onClick, className = "") => {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = text;
  if (className) b.className = className;
  b.addEventListener("click", onClick);
  return b;
};

function close({ restoreFocus = false } = {}) {
  open = false;
  observer?.disconnect();
  document.documentElement.style.removeProperty("--consent-h");
  document.removeEventListener("keydown", onKey);
  for (const popover of box?.children ?? []) closePopover(popover);
  box?.replaceChildren();
  document.body.classList.remove("consent-open");
  if (restoreFocus && trigger?.isConnected) trigger.focus();
}

function paint() {
  box.replaceChildren();
  if (!open) return;
  const decision = getConsent();
  const reconsent = needsReconsent();
  const section = document.createElement("section");
  section.className = "consent-banner";
  initPopover(section, "manual"); // non-modal: no focus trap, the page stays usable
  section.setAttribute("aria-label", t("consentSettings"));
  const text = document.createElement("p");
  text.textContent = t("consentText");
  const link = document.createElement("a");
  link.href = localHref(PRIVACY_PATH);
  link.setAttribute("data-link", "");
  link.addEventListener("click", () => {
    trigger = null;
    close();
  });
  link.textContent = t("privacyLink");
  text.append(" ", link);
  section.append(text);
  if (decision !== null) {
    const state = document.createElement("p");
    state.className = "consent-state";
    state.textContent = t(decision === "granted" ? "consentCurrentGranted" : "consentCurrentDenied");
    section.append(state);
  }
  const buttons = document.createElement("div");
  const choose = (value) => () => {
    setConsent(value);
    if (value === "granted") { trackVisit(); startVitals(); }
    close({ restoreFocus: true });
  };
  const dismiss = () => {
    if (decision === null || reconsent) snooze();
    close({ restoreFocus: true });
  };
  buttons.append(
    button(t("consentAccept"), choose("granted")),
    button(t("consentReject"), choose("denied"), "secondary"),
    button(decision === null || reconsent ? t("consentLater") : t("consentClose"), dismiss, "secondary"),
  );
  section.append(buttons);
  escape = (event) => {
    if (event.key === "Escape") dismiss();
  };
  box.append(section);
  openPopover(section);
  reserveSpace(section);
  document.removeEventListener("keydown", onKey);
  document.addEventListener("keydown", onKey);
  document.body.classList.add("consent-open");
}

/** Mounts the notice in `container` and starts listening for the first favorite. */
export function initConsent(container) {
  box = container;
  open = false;
  box.replaceChildren();
  if (!initConsent.listening) {
    initConsent.listening = true;
    document.addEventListener(FAVORITE_ADDED_EVENT, () => {
      if (box && !open && (getConsent() === null || needsReconsent()) && !isSnoozed()) {
        trigger = document.activeElement; // the heart: focus is not stolen and goes back there on close
        open = true;
        paint();
      }
    });
  }
}

/** Opens the notice from the footer to see or change the decision. */
export function openConsentSettings(from = null) {
  if (!box) return;
  trigger = from;
  open = true;
  paint();
  box.querySelector("button")?.focus();
}

/** Repaints (language change). */
export function refreshConsent() {
  if (box && open) paint();
}
