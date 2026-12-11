// @vitest-environment happy-dom
// Header: brand linked to "/", main nav and aria-current per route (BOLO-66).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { markCurrentNav, renderSiteNav } from "../web/src/site-nav.js";

const HTML = readFileSync("web/index.html", "utf8");
const es = JSON.parse(readFileSync("web/src/locales/es.json", "utf8"));
const en = JSON.parse(readFileSync("web/src/locales/en.json", "utf8"));

const mount = () => {
  document.body.innerHTML = HTML.slice(HTML.indexOf("<body>") + 6, HTML.indexOf("</body>"));
  const nav = document.querySelector(".site-nav");
  renderSiteNav(nav);
  return nav;
};

describe("static header", () => {
  it("the h1 is the wordmark, outside the nav", () => {
    mount();
    const h1s = document.querySelectorAll("h1");
    expect(h1s).toHaveLength(1);
    expect(h1s[0].querySelector(".wordmark").textContent).toBe("BOL\u00d3METRO");
    expect(h1s[0].closest("nav")).toBeNull();
    expect(document.querySelector("a.brand")).toBeNull();
  });

  it("the nav has Agenda, Tickets, Favorites and a Search button (BOLO-152)", () => {
    const nav = mount();
    const links = [...nav.querySelectorAll("a")];
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["/", "/entradas", "/favorites"]);
    expect([...nav.children].map((c) => c.dataset.nav)).toEqual(["home", "tickets", "favorites", "search"]);
    expect(nav.querySelector("button#nav-search").type).toBe("button");
    expect(nav.querySelector(".nav-label").textContent).toBe(es.navHome);
    expect(en.navTickets).toBe("Tickets");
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
    ["tickets", ["/entradas"]],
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
    expect(nav.querySelector('a[href="/en"]')).not.toBeNull();
    expect(nav.querySelector('a[href="/en/favorites"]').getAttribute("aria-current")).toBe("page");
    expect(nav.querySelector('a[href="/en"]').hasAttribute("aria-current")).toBe(false);
    setLanguage("es", { storage: null });
    markCurrentNav(nav, { name: "home" });
    expect(nav.querySelector('a[href="/"]').getAttribute("aria-current")).toBe("page");
  });
});
