// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { renderActionsMenu } from "../web/src/actions-menu.js";
import { installPopoverPolyfill } from "./helpers/popover-polyfill.js";

let container;
let uninstall = null;
function menu(id) {
  const a = document.createElement("a");
  a.href = "#x";
  a.textContent = "Uno";
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = "Dos";
  const node = renderActionsMenu({ id, label: `More actions ${id}`, items: [a, b] });
  container.append(node);
  return { node, button: node.querySelector("button.more-actions"), panel: node.querySelector("ul.actions-menu"), a, b };
}
const press = (target, key) => target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));

beforeEach(() => {
  document.body.innerHTML = "";
  container = document.createElement("div");
  document.body.append(container);
});
afterEach(() => { uninstall?.(); uninstall = null; });

describe("renderActionsMenu (native popover)", () => {
  beforeEach(() => { uninstall = installPopoverPolyfill(); });

  it("is a popover=auto panel opened declaratively by the button", () => {
    const { button, panel } = menu("m1");
    expect(panel.getAttribute("popover")).toBe("auto");
    expect(button.getAttribute("popovertarget")).toBe("m1");
    expect(button.getAttribute("aria-controls")).toBe("m1");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.getAttribute("aria-label")).toBe("More actions m1");
    expect(button.querySelector("[aria-hidden='true']").textContent).toBe("⋯");
    expect(panel.hasAttribute("role")).toBe(false);
    expect(panel.hidden).toBe(false); // the UA hides it while closed, not `hidden`
    expect(panel.querySelectorAll("li")).toHaveLength(2);
  });

  it("aria-expanded follows the popover state", () => {
    const { button, panel } = menu("m1");
    button.click();
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(panel.matches(":popover-open")).toBe(true);
    button.click();
    expect(button.getAttribute("aria-expanded")).toBe("false");
  });

  it("Escape closes it", () => {
    const { button, panel, a } = menu("m1");
    button.click();
    a.focus();
    press(a, "Escape");
    expect(panel.matches(":popover-open")).toBe(false);
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(button);
  });

  it("closes on a click outside", () => {
    const { button, panel } = menu("m1");
    button.click();
    document.body.click();
    expect(panel.matches(":popover-open")).toBe(false);
  });

  it("opening one menu closes the other", () => {
    const one = menu("m1");
    const two = menu("m2");
    one.button.click();
    two.button.click();
    expect(one.button.getAttribute("aria-expanded")).toBe("false");
    expect(two.button.getAttribute("aria-expanded")).toBe("true");
  });

  it("activating an option closes the menu and returns focus to the button", () => {
    const { button, panel, b } = menu("m1");
    button.click();
    b.focus();
    b.click();
    expect(panel.matches(":popover-open")).toBe(false);
    expect(document.activeElement).toBe(button);
  });

  it("extras live outside the popover", () => {
    const dialog = document.createElement("dialog");
    const node = renderActionsMenu({ id: "m3", label: "x", items: [], extras: [dialog] });
    expect(node.querySelector("ul.actions-menu").contains(dialog)).toBe(false);
    expect(node.contains(dialog)).toBe(true);
  });
});

describe("renderActionsMenu (degradation without popover support)", () => {
  it("starts hidden and still opens, closes with Escape and on an outside click", () => {
    const { button, panel, a } = menu("m1");
    expect(panel.hidden).toBe(true);
    button.click();
    expect(panel.hidden).toBe(false);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(a.isConnected).toBe(true); // links stay operable
    press(document.body, "Escape");
    expect(panel.hidden).toBe(true);
    expect(button.getAttribute("aria-expanded")).toBe("false");
    button.click();
    document.body.click();
    expect(panel.hidden).toBe(true);
  });

  it("opening one menu closes the other", () => {
    const one = menu("m1");
    const two = menu("m2");
    one.button.click();
    two.button.click();
    expect(one.panel.hidden).toBe(true);
    expect(two.panel.hidden).toBe(false);
  });

  it("choosing an option closes it", () => {
    const { button, panel, b } = menu("m1");
    button.click();
    b.click();
    expect(panel.hidden).toBe(true);
    expect(document.activeElement).toBe(button);
  });
});
