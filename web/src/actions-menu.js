// "More actions" (ellipsis) menu of a concert: disclosure button (not role="menu") + native popover.
// The button opens it with `popovertarget`; Escape, a click outside and exclusivity between menus are native.
// JS only syncs aria-expanded and closes the panel when an option is chosen.
import { bindNativeFallbacks, closePopover, initPopover } from "./native-ui.js";

function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

/** `items`: nodes wrapped in <li>. `id` is the panel id. `extras`: nodes that live next to the panel (e.g. <dialog>), outside the popover. */
export function renderActionsMenu({ id, label, items, extras = [] }) {
  bindNativeFallbacks();
  const button = el("button", { type: "button", class: "more-actions", "aria-expanded": "false", "aria-controls": id, "aria-label": label, popovertarget: id },
    el("span", { "aria-hidden": "true" }, "⋯"));
  const panel = el("ul", { id, class: "actions-menu" }, ...items.map((item) => el("li", {}, item)));
  initPopover(panel, "auto");
  // `toggle` does not bubble: one listener per panel
  panel.addEventListener("toggle", (event) => button.setAttribute("aria-expanded", String(event.newState === "open")));
  // Choosing an option closes the menu; focus goes to the button (a dialog opened afterwards returns here when closed)
  panel.addEventListener("click", (event) => {
    if (!event.target.closest("a, button")) return;
    closePopover(panel);
    button.focus();
  });
  return el("div", { class: "actions-wrap" }, button, panel, ...extras);
}
