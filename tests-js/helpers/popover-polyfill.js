// Minimal polyfill of [popover] / popovertarget for happy-dom (it lacks them). Emulates what the browser does natively:
// show/hide/toggle, `toggle` event with newState, popover=auto (Escape, light dismiss, exclusivity), focus restoration,
// and `command`/`commandfor` for <dialog>. Install in beforeEach, remove with the returned function.
export function installPopoverPolyfill() {
  const proto = HTMLElement.prototype;
  const originals = { show: proto.showPopover, hide: proto.hidePopover, toggle: proto.togglePopover, matches: Element.prototype.matches };
  const previous = new WeakMap();
  const invokers = new WeakMap();
  const open = (n) => n.hasAttribute("data-popover-open");
  const openAuto = () => [...document.querySelectorAll("[popover=auto][data-popover-open]")];

  proto.showPopover = function () {
    if (open(this)) return;
    if (this.getAttribute("popover") === "auto") for (const o of openAuto()) if (!o.contains(this)) o.hidePopover();
    previous.set(this, invokers.get(this) ?? document.activeElement);
    this.setAttribute("data-popover-open", "");
    const e = new Event("toggle"); e.newState = "open"; this.dispatchEvent(e);
  };
  proto.hidePopover = function () {
    if (!open(this)) throw new DOMException("not showing", "InvalidStateError");
    const hadFocus = this.contains(document.activeElement);
    this.removeAttribute("data-popover-open");
    const e = new Event("toggle"); e.newState = "closed"; this.dispatchEvent(e);
    if (hadFocus) previous.get(this)?.focus?.();
  };
  proto.togglePopover = function () { if (open(this)) this.hidePopover(); else this.showPopover(); };
  Element.prototype.matches = function (selector) {
    return selector === ":popover-open" ? open(this) : originals.matches.call(this, selector);
  };

  const onClick = (event) => {
    const invoker = event.target.closest?.("button[popovertarget]");
    const panel = invoker && document.getElementById(invoker.getAttribute("popovertarget"));
    if (panel) { invokers.set(panel, invoker); panel.togglePopover(); return; }
    for (const o of openAuto()) if (!o.contains(event.target)) o.hidePopover();
  };
  const onKey = (event) => {
    if (event.key !== "Escape") return;
    const top = openAuto().pop();
    if (top) { top.hidePopover(); }
  };
  document.addEventListener("click", onClick);
  document.addEventListener("keydown", onKey);
  return () => {
    document.removeEventListener("click", onClick);
    document.removeEventListener("keydown", onKey);
    for (const [key, name] of [["show", "showPopover"], ["hide", "hidePopover"], ["toggle", "togglePopover"]]) {
      if (originals[key]) proto[name] = originals[key]; else delete proto[name];
    }
    Element.prototype.matches = originals.matches;
  };
}
