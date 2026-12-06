// Helpers over native HTML UI ([popover], popovertarget, <dialog>, command/commandfor).
// Browsers with support need no JS to open/close; without it (older engines, happy-dom) a small
// degradation uses `hidden` + `data-popover-open` and a few global listeners, bound only then.

export const hasPopover = () => typeof HTMLElement.prototype.showPopover === "function";
export const hasInvokers = () => typeof HTMLButtonElement !== "undefined" && "commandForElement" in HTMLButtonElement.prototype;
export const canShareNatively = () => typeof navigator !== "undefined" && typeof navigator.share === "function";

export function isPopoverOpen(node) {
  if (!hasPopover()) return node.hasAttribute("data-popover-open"); // degradation
  try {
    return node.matches(":popover-open");
  } catch {
    return false;
  }
}

function fire(node, open) {
  const event = new Event("toggle");
  event.newState = open ? "open" : "closed";
  node.dispatchEvent(event);
}

export function openPopover(node) {
  if (isPopoverOpen(node)) return;
  if (hasPopover()) return node.showPopover();
  if (node.getAttribute("popover") === "auto") closeAuto(node);
  node.hidden = false;
  node.setAttribute("data-popover-open", "");
  fire(node, true);
}

export function closePopover(node) {
  if (!isPopoverOpen(node)) return;
  if (hasPopover()) return node.hidePopover();
  node.hidden = true;
  node.removeAttribute("data-popover-open");
  fire(node, false);
}

/** Initial state: closed. Native popovers are hidden by the UA; the degradation needs `hidden`. */
export function initPopover(node, mode) {
  node.setAttribute("popover", mode);
  if (!hasPopover()) node.hidden = true;
}

function closeAuto(except = null) {
  for (const open of document.querySelectorAll("[popover=auto][data-popover-open]")) {
    if (open !== except && !open.contains(except)) closePopover(open);
  }
}

let bound = false;
/** Binds, once, the degradation for popovertarget / command; each listener does nothing if the browser supports it. */
export function bindNativeFallbacks() {
  if (bound) return;
  bound = true;
  document.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (!hasPopover()) {
      const invoker = target.closest("button[popovertarget]");
      const panel = invoker && document.getElementById(invoker.getAttribute("popovertarget"));
      if (panel) {
        if (isPopoverOpen(panel)) closePopover(panel);
        else openPopover(panel);
      } else {
        for (const open of document.querySelectorAll("[popover=auto][data-popover-open]")) {
          if (!open.contains(target)) closePopover(open);
        }
      }
    }
    if (!hasInvokers()) {
      const button = target.closest("button[commandfor]");
      const dialog = button && document.getElementById(button.getAttribute("commandfor"));
      const command = button?.getAttribute("command");
      if (dialog instanceof HTMLDialogElement) {
        if (command === "show-modal" && !dialog.open) dialog.showModal();
        else if (command === "close" || command === "request-close") dialog.close();
      }
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || hasPopover()) return;
    for (const open of document.querySelectorAll("[popover=auto][data-popover-open]")) {
      closePopover(open);
      document.querySelector(`[popovertarget="${open.id}"]`)?.focus();
    }
  });
}

/** Whether an auto popover or a modal dialog is open (they own Escape). */
export function overlayOpen() {
  return [...document.querySelectorAll("[popover=auto], dialog")].some((n) => (n.tagName === "DIALOG" ? n.open : isPopoverOpen(n)));
}

// Bottom sheet (BOLO-106): modal <dialog class="sheet">. The browser closes it with Esc; so do the [data-sheet-close] button,
// closedby="any" and, as a fallback, a click on the backdrop (the target is the dialog itself).
let sheetOpener = null;

export function initSheet(dialog) {
  dialog.setAttribute("closedby", "any");
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog || event.target.closest?.("[data-sheet-close]")) closeSheet(dialog);
  });
  dialog.addEventListener("close", () => {
    if (sheetOpener?.isConnected) sheetOpener.focus();
    sheetOpener = null;
  });
}

export function openSheet(dialog) {
  if (dialog.hasAttribute("open")) return;
  sheetOpener = document.activeElement;
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
}

export function closeSheet(dialog) {
  if (!dialog.hasAttribute("open")) return;
  if (typeof dialog.close === "function") dialog.close();
  else dialog.removeAttribute("open");
}
