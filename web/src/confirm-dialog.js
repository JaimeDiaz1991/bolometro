// Modal confirmation dialog (not wired yet). Closes on Esc and on click outside the panel.
import { t } from "./i18n.js";

/**
 * Shows a modal confirmation dialog.
 * @param {{ message: string, confirmLabel?: string, cancelLabel?: string }} options
 * @returns {Promise<boolean>} true if confirmed, false if cancelled or dismissed.
 */
export function confirmDialog({ message, confirmLabel, cancelLabel }) {
  return new Promise((resolve) => {
    const dialog = document.createElement("dialog");
    dialog.className = "confirm-dialog";

    const text = document.createElement("p");
    text.textContent = message;

    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.textContent = cancelLabel ?? t("cancel");
    cancel.value = "cancel";

    const ok = document.createElement("button");
    ok.type = "button";
    ok.textContent = confirmLabel ?? t("confirm");
    ok.value = "confirm";

    const actions = document.createElement("div");
    actions.className = "confirm-actions";
    actions.append(cancel, ok);
    dialog.append(text, actions);

    let result = false;
    ok.addEventListener("click", () => {
      result = true;
      dialog.close();
    });
    cancel.addEventListener("click", () => dialog.close());
    // Click on the backdrop targets the <dialog> itself, never its children.
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(result);
    });

    document.body.append(dialog);
    dialog.showModal();
  });
}
