// @vitest-environment happy-dom
import axe from "axe-core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderSearchBox } from "../web/src/search-box.js";
import { setLanguage } from "../web/src/i18n.js";
import { ISSUES_URL } from "../web/src/shared/accessibility.js";

const concerts = [
  { artist: "Bol\u00f3metro", bandSlug: "bolometro", venue: "Sala Estraperlo", city: "Badalona" },
  { artist: "<img src=x onerror=alert(1)>", bandSlug: "xss", venue: "Boite", city: "Burgos" },
];
let onQuery, onCity, onNavigate, box, input;
const key = (k) => input.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
const type = (v) => { input.value = v; input.dispatchEvent(new Event("input", { bubbles: true })); };

beforeEach(() => {
  setLanguage("es", { storage: null });
  document.body.innerHTML = "";
  onQuery = vi.fn(); onCity = vi.fn(); onNavigate = vi.fn();
  box = renderSearchBox({ concerts, bands: [], query: "", onQuery, onCity, onNavigate });
  document.body.append(box);
  input = box.querySelector("input");
});

describe("search box", () => {
  it("ARIA roles and attributes", () => {
    expect(input.getAttribute("role")).toBe("combobox");
    expect(input.getAttribute("aria-expanded")).toBe("false");
    expect(box.querySelector("label").getAttribute("for")).toBe(input.id);
    type("bolo");
    expect(input.getAttribute("aria-expanded")).toBe("true");
    const list = box.querySelector("[role=listbox]");
    expect(input.getAttribute("aria-controls")).toBe(list.id);
    expect(list.querySelectorAll("[role=option]").length).toBeGreaterThan(0);
    expect(box.querySelector("[aria-live=polite]").textContent).not.toBe("");
  });
  it("keyboard and activedescendant", () => {
    type("bolo");
    key("ArrowDown");
    const first = box.querySelector("[role=option]");
    expect(input.getAttribute("aria-activedescendant")).toBe(first.id);
    expect(first.getAttribute("aria-selected")).toBe("true");
    key("End");
    key("Home");
    key("ArrowUp");
    key("Escape");
    expect(input.getAttribute("aria-expanded")).toBe("false");
    key("Escape");
    expect(input.value).toBe("");
  });
  it("selects band, city and venue", () => {
    type("bolometro"); key("ArrowDown"); key("Enter");
    expect(onNavigate).toHaveBeenCalledWith("/bands/bolometro");
    type("badalona"); key("ArrowDown"); key("Enter");
    expect(onCity).toHaveBeenCalledWith("Badalona");
    type("estraperlo"); key("ArrowDown"); key("Enter");
    expect(onQuery).toHaveBeenCalledWith("Sala Estraperlo");
  });
  it("Enter sin opci\u00f3n activa aplica q libre", () => {
    type("zzz"); key("Enter");
    expect(onQuery).toHaveBeenCalledWith("zzz");
  });
  it("no results links to suggest a band", () => {
    type("zzzz");
    const a = box.querySelector("a.suggest-band");
    expect(a.href.startsWith(ISSUES_URL)).toBe(true);
    expect(a.getAttribute("rel")).toContain("noopener");
  });
  it("does not parse HTML", () => {
    type("img");
    expect(box.querySelector("img")).toBeNull();
    expect(box.textContent).toContain("<img");
  });
  it("axe: open and empty", async () => {
    type("bolo");
    expect((await axe.run(box, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
    type("zzzz");
    expect((await axe.run(box, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
  });
});

describe("search box: extra", () => {
  it("Escape with the list closed and empty input does nothing", () => {
    key("Escape");
    expect(onQuery).not.toHaveBeenCalled();
    expect(input.getAttribute("aria-expanded")).toBe("false");
  });
  it("Home and End move the active option", () => {
    type("bo");
    const n = box.querySelectorAll("[role=option]").length;
    expect(n).toBeGreaterThan(1);
    key("End");
    expect(box.querySelectorAll("[role=option]")[n - 1].getAttribute("aria-selected")).toBe("true");
    key("Home");
    expect(box.querySelectorAll("[role=option]")[0].getAttribute("aria-selected")).toBe("true");
  });
  it("Home and End do nothing with the list closed", () => {
    key("End");
    expect(input.hasAttribute("aria-activedescendant")).toBe(false);
  });
  it("focus stays in the input after choosing by click", () => {
    input.focus();
    type("badalona");
    const li = box.querySelector("[role=option]");
    li.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    li.click();
    expect(document.activeElement).toBe(input);
    expect(onCity).toHaveBeenCalledWith("Badalona");
  });
  it("a second box gets a unique id", () => {
    const second = renderSearchBox({ concerts, query: "" });
    document.body.append(second);
    const ids = [...document.querySelectorAll("[id]")].map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(second.querySelector("label").getAttribute("for")).toBe(second.querySelector("input").id);
  });
  it("only one live region", () => {
    type("zzzz");
    expect(box.querySelectorAll("[aria-live]").length).toBe(1);
  });
  it("one character: no suggestions (min 2)", () => {
    type("b");
    expect(box.querySelectorAll("[role=option]").length).toBe(0);
    expect(box.querySelector(".search-empty").hidden).toBe(true);
    key("Enter");
    expect(onQuery).toHaveBeenCalledWith("b"); // the explicit free filter has no minimum
  });
});
