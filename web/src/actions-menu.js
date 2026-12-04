// "More actions" (ellipsis) menu of a concert: disclosure button (not role="menu") + list of options.
// Tab walks the options; Escape, a click outside or moving focus away closes it.
function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

function setOpen(wrap, open) {
  const button = wrap.querySelector(":scope > button.more-actions");
  button.setAttribute("aria-expanded", String(open));
  wrap.querySelector(":scope > ul.actions-menu").hidden = !open;
}

const isOpen = (wrap) => wrap.querySelector(":scope > button.more-actions").getAttribute("aria-expanded") === "true";
const openMenus = () => [...document.querySelectorAll(".actions-wrap")].filter(isOpen);

// One global listener (as in favorite-button.js); no cleanup needed
let bound = false;
function bindGlobal() {
  if (bound) return;
  bound = true;
  document.addEventListener("click", (event) => {
    for (const wrap of openMenus()) if (!wrap.contains(event.target)) setOpen(wrap, false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    for (const wrap of openMenus()) {
      setOpen(wrap, false);
      wrap.querySelector(":scope > button.more-actions").focus();
    }
  });
}

/** `items`: nodes (links, buttons or groups) wrapped in <li>. `id` is the panel id. */
export function renderActionsMenu({ id, label, items }) {
  bindGlobal();
  const button = el("button", { type: "button", class: "more-actions", "aria-expanded": "false", "aria-controls": id, "aria-label": label },
    el("span", { "aria-hidden": "true" }, "⋯"));
  const panel = el("ul", { id, class: "actions-menu" }, ...items.map((item) => el("li", {}, item)));
  panel.hidden = true;
  const wrap = el("div", { class: "actions-wrap" }, button, panel);
  button.addEventListener("click", () => {
    const open = !isOpen(wrap);
    if (open) for (const other of openMenus()) if (other !== wrap) setOpen(other, false);
    setOpen(wrap, open);
  });
  // Choosing an option closes the menu and returns focus to the button
  panel.addEventListener("click", (event) => {
    if (!event.target.closest("a, button")) return;
    setOpen(wrap, false);
    button.focus();
  });
  // Focus leaves the menu (Tab or Shift+Tab)
  wrap.addEventListener("focusout", (event) => {
    if (event.relatedTarget && !wrap.contains(event.relatedTarget)) setOpen(wrap, false);
  });
  return wrap;
}
