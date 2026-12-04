// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { renderActionsMenu } from "../web/src/actions-menu.js";

let container;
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

describe("renderActionsMenu", () => {
  it("starts closed with aria-controls pointing at the hidden panel", () => {
    const { button, panel } = menu("m1");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.getAttribute("aria-controls")).toBe("m1");
    expect(button.getAttribute("aria-label")).toBe("More actions m1");
    expect(button.querySelector("[aria-hidden='true']").textContent).toBe("⋯");
    expect(panel.id).toBe("m1");
    expect(panel.hidden).toBe(true);
    expect(panel.querySelectorAll("li")).toHaveLength(2);
  });

  it("toggles aria-expanded and hidden on click", () => {
    const { button, panel } = menu("m1");
    button.click();
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(panel.hidden).toBe(false);
    button.click();
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(panel.hidden).toBe(true);
  });

  it("closes with Escape and returns focus to the button", () => {
    const { button, panel, a } = menu("m1");
    button.click();
    a.focus();
    press(a, "Escape");
    expect(panel.hidden).toBe(true);
    expect(document.activeElement).toBe(button);
  });

  it("closes on a click outside", () => {
    const { button, panel } = menu("m1");
    button.click();
    document.body.click();
    expect(panel.hidden).toBe(true);
    expect(button.getAttribute("aria-expanded")).toBe("false");
  });

  it("opening one menu closes the other", () => {
    const one = menu("m1");
    const two = menu("m2");
    one.button.click();
    two.button.click();
    expect(one.panel.hidden).toBe(true);
    expect(two.panel.hidden).toBe(false);
  });

  it("closes when focus leaves the menu", () => {
    const { button, panel, b } = menu("m1");
    const outside = document.createElement("button");
    container.append(outside);
    button.click();
    b.focus();
    outside.focus();
    expect(panel.hidden).toBe(true);
  });

  it("activating an option closes the menu and returns focus to the button", () => {
    const { button, panel, b } = menu("m1");
    button.click();
    b.focus();
    b.click();
    expect(panel.hidden).toBe(true);
    expect(document.activeElement).toBe(button);
  });
});
