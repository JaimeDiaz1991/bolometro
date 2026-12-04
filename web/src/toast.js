// One toast container (#toast, role="status") created at start-up so screen readers announce changes.
import { t } from "./i18n.js";

let container = null;
let timer = null;
let paused = false;

function ensure() {
  if (container?.isConnected) return container;
  container = document.getElementById("toast");
  if (!container) {
    container = document.createElement("div");
    container.id = "toast";
    container.className = "toast";
    container.setAttribute("role", "status");
    container.setAttribute("aria-atomic", "true");
    container.hidden = true;
    document.body.append(container);
  }
  return container;
}

/** Creates the container early (before its text changes). */
export const mountToast = () => ensure();

export function hideToast() {
  clearTimeout(timer);
  const box = ensure();
  box.replaceChildren();
  box.hidden = true;
  box.classList.remove("error");
  box.setAttribute("role", "status");
}

function show({ message, note, actionLabel, onAction, ms, error }) {
  const box = ensure();
  clearTimeout(timer);
  paused = false;
  box.classList.toggle("error", Boolean(error));
  box.setAttribute("role", error ? "alert" : "status");
  const text = document.createElement("span");
  text.textContent = message;
  box.replaceChildren(text);
  if (note) {
    const extra = document.createElement("span");
    extra.className = "toast-note";
    extra.textContent = note;
    box.append(extra);
  }
  if (actionLabel && onAction) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "toast-action";
    button.textContent = actionLabel;
    button.addEventListener("click", () => { hideToast(); onAction(); });
    box.append(button);
  }
  box.hidden = false;
  const arm = () => { timer = setTimeout(() => (paused ? arm() : hideToast()), ms); };
  box.onmouseenter = box.onfocusin = () => { paused = true; };
  box.onmouseleave = box.onfocusout = () => { paused = false; clearTimeout(timer); arm(); };
  arm();
}

// With a `note` (long notice) the toast lasts longer
export const showToast = ({ message, note, actionLabel, onAction, ms = note ? 8000 : 5000 }) =>
  show({ message, note, actionLabel, onAction, ms });

/** Longer-lived message for a failed save. */
export const showError = (message = t("favoritesSaveError")) => show({ message, ms: 10000, error: true });
