// @vitest-environment happy-dom
// Header: brand linked to "/", main nav and aria-current per route (BOLO-66).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { markCurrentNav } from "../web/src/site-nav.js";

const HTML = readFileSync("web/index.html", "utf8");
const es = JSON.parse(readFileSync("web/src/locales/es.json", "utf8"));
const en = JSON.parse(readFileSync("web/src/locales/en.json", "utf8"));

const mount = () => {
  document.body.innerHTML = HTML.slice(HTML.indexOf("<body>") + 6, HTML.indexOf("</body>"));
  return document.querySelector(".site-nav");
};

describe("static header", () => {
  it("the brand links to / and sits outside the h1", () => {
    mount();
    const brand = document.querySelector("a.brand");
    expect(brand.getAttribute("href")).toBe("/");
    expect(brand.hasAttribute("data-link")).toBe(true);
    expect(brand.textContent.trim()).toBe("Bol\u00f3metro");
    const h1s = document.querySelectorAll("h1");
    expect(h1s).toHaveLength(1);
    expect(h1s[0].querySelector(".brand")).toBeNull();
    expect(h1s[0].textContent).not.toContain("Bol\u00f3metro");
    expect(h1s[0].getAttribute("data-i18n")).toBe("heading");
  });

  it("the nav has Concerts and My favorites", () => {
    const nav = mount();
    const links = [...nav.querySelectorAll("a")];
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["/", "/favorites"]);
    expect(links.map((a) => a.dataset.i18n)).toEqual(["homeLink", "favoritesLink"]);
    expect(es.homeLink).toBe("Conciertos");
    expect(en.homeLink).toBe("Concerts");
  });
});

describe("footer link", () => {
  it("markCurrentNav marks /accesibilidad in the footer on its route", () => {
    document.body.innerHTML = '<footer><a href="/accesibilidad">x</a></footer>';
    const footer = document.querySelector("footer");
    markCurrentNav(footer, { name: "accessibility" });
    expect(footer.querySelector("a").getAttribute("aria-current")).toBe("page");
    markCurrentNav(footer, { name: "home" });
    expect(footer.querySelector("a").hasAttribute("aria-current")).toBe(false);
  });
});

describe("markCurrentNav", () => {
  const current = (nav) => [...nav.querySelectorAll("a")].filter((a) => a.getAttribute("aria-current") === "page").map((a) => a.getAttribute("href"));

  it.each([
    ["home", ["/"]],
    ["favorites", ["/favorites"]],
    ["band", []],
    ["style", []],
    ["notfound", []],
    ["metrics", []],
  ])("route %s", (name, expected) => {
    const nav = mount();
    markCurrentNav(nav, { name });
    expect(current(nav)).toEqual(expected);
  });

  it("clears the previous mark when the route changes", () => {
    const nav = mount();
    markCurrentNav(nav, { name: "home" });
    markCurrentNav(nav, { name: "favorites" });
    expect(current(nav)).toEqual(["/favorites"]);
  });
});

describe("nav links per language (BOLO-72)", () => {
  it("localizeLinks and markCurrentNav use /en in English and keep aria-current", async () => {
    const { setLanguage } = await import("../web/src/i18n.js");
    const { localizeLinks } = await import("../web/src/site-nav.js");
    const nav = mount();
    setLanguage("en", { storage: null });
    localizeLinks(nav.parentElement);
    markCurrentNav(nav, { name: "favorites" });
    expect(document.querySelector("a.brand").getAttribute("href")).toBe("/en");
    expect(nav.querySelector('a[href="/en/favorites"]').getAttribute("aria-current")).toBe("page");
    expect(nav.querySelector('a[href="/en"]').hasAttribute("aria-current")).toBe(false);
    setLanguage("es", { storage: null });
    markCurrentNav(nav, { name: "home" });
    expect(nav.querySelector('a[href="/"]').getAttribute("aria-current")).toBe("page");
  });
});
