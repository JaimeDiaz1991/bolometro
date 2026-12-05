// "Subscribe to calendar" (BOLO-77): webcal:// link and a button to copy the https URL.
import { t } from "./i18n.js";
import { showToast } from "./toast.js";

/** `webcal`/`https`: feed URLs; `name`: band or list, for the accessible name. */
export function renderSubscribe({ webcal, https, name, note = false }) {
  const link = document.createElement("a");
  link.className = "subscribe-link";
  link.href = webcal;
  link.textContent = t("subscribeLabel");
  link.setAttribute("aria-label", name ? t("subscribeAria", { label: t("subscribeLabel"), name }) : t("subscribeAriaFavorites"));
  const copy = document.createElement("button");
  copy.type = "button";
  copy.className = "subscribe-copy";
  copy.textContent = t("subscribeCopy");
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(https);
      showToast({ message: t("subscribeCopied") });
    } catch {
      window.prompt?.(t("subscribeCopy"), https);
    }
  });
  const box = document.createElement("div");
  box.className = "subscribe";
  box.append(link, copy);
  if (note) {
    const p = document.createElement("p");
    p.className = "subscribe-note";
    p.textContent = t("subscribePrivacy");
    box.append(p);
  }
  return box;
}
