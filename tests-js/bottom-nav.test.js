// @vitest-environment happy-dom
// BOLO-152: single nav (4 destinations), counters, placement and keyboard.
import axe from "axe-core";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { placeNav, watchKeyboard } from "../web/src/bottom-nav.js";
import { focusSearch, markCurrentNav, paintCount, renderSiteNav } from "../web/src/site-nav.js";
import { parseRoute } from "../web/src/router.js";
import { setLanguage } from "../web/src/i18n.js";

const HTML = readFileSync("web/index.html", "utf8");
const mount = () => {
  document.body.innerHTML = HTML.slice(HTML.indexOf("<body>") + 6, HTML.indexOf("</body>"));
  const nav = document.querySelector(".site-nav");
  renderSiteNav(nav);
  return nav;
};
const current = (nav) => [...nav.querySelectorAll("[aria-current]")].map((a) => a.getAttribute("href"));

afterEach(() => { setLanguage("es", { storage: null }); vi.unstubAllGlobals(); document.documentElement.removeAttribute("data-keyboard"); });

describe("nav", () => {
  it("is the only nav of the header with 4 ordered destinations and an accessible name", () => {
    const nav = mount();
    expect(document.querySelectorAll("nav.site-nav")).toHaveLength(1);
    expect([...nav.children].map((c) => c.dataset.nav)).toEqual(["home", "tickets", "favorites", "search"]);
    expect([...nav.querySelectorAll(".nav-label")].map((l) => l.textContent)).toEqual(["Agenda", "Entradas", "Favoritos", "Buscar"]);
    expect(nav.getAttribute("aria-label")).toBe("Bol\u00f3metro");
    expect(nav.querySelector('[data-nav="search"]').hasAttribute("aria-current")).toBe(false);
  });

  it("aria-current by route: home, tickets, favorites; band page none", () => {
    const nav = mount();
    for (const [path, expected] of [["/", ["/"]], ["/entradas", ["/entradas"]], ["/favorites", ["/favorites"]], ["/bands/x", []], ["/conciertos/x", []]]) {
      markCurrentNav(nav, parseRoute(path));
      expect(current(nav)).toEqual(expected);
    }
  });

  it("localizes in English", () => {
    setLanguage("en", { storage: null });
    const nav = mount();
    markCurrentNav(nav, parseRoute("/en/entradas"));
    expect(current(nav)).toEqual(["/en/entradas"]);
    expect(nav.querySelector('[data-nav="tickets"] .nav-label').textContent).toBe("Tickets");
  });

  it("counters: hidden with 0, number plus full phrase for screen readers with N, ids kept", () => {
    const nav = mount();
    const sales = nav.querySelector("#sales-count");
    const favs = nav.querySelector("#fav-count");
    expect(sales.hidden).toBe(true);
    paintCount(sales, 3, "navSalesWeek");
    expect(sales.hidden).toBe(false);
    expect(sales.querySelector('[aria-hidden="true"]').textContent).toBe("3");
    expect(sales.querySelector(".visually-hidden").textContent).toBe("3 ventas esta semana");
    paintCount(favs, 1, "favoritesCount");
    expect(favs.querySelector(".visually-hidden").textContent).toBe("1 favorito");
    paintCount(sales, 0, "navSalesWeek");
    expect(sales.hidden).toBe(true);
    expect(sales.textContent).toBe("");
  });

  it("has no inline style and axe finds no violations", async () => {
    const nav = mount();
    expect(nav.querySelector("[style]")).toBeNull();
    const { violations } = await axe.run(document.body, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(violations.map((v) => v.id)).toEqual([]);
  });
});

describe("search", () => {
  it("focuses the search box when it already exists", async () => {
    mount();
    document.body.insertAdjacentHTML("beforeend", '<div class="search-box"><input type="search"></div>');
    const navigate = vi.fn();
    await focusSearch(navigate);
    expect(document.activeElement).toBe(document.querySelector("input[type=search]"));
    expect(navigate).not.toHaveBeenCalled();
  });

  it("goes to the agenda first from another page", async () => {
    mount();
    const navigate = vi.fn(async () => document.body.insertAdjacentHTML("beforeend", '<div class="search-box"><input type="search"></div>'));
    await focusSearch(navigate);
    expect(navigate).toHaveBeenCalledWith("/");
    expect(document.activeElement.type).toBe("search");
  });
});

describe("search (language and waiting)", () => {
  const box = '<div class="search-box"><input type="search"></div>';

  it("navigates with the language prefix", async () => {
    mount();
    await setLanguage("en");
    const navigate = vi.fn(async () => document.body.insertAdjacentHTML("beforeend", box));
    await focusSearch(navigate);
    expect(navigate).toHaveBeenCalledWith("/en");
    await setLanguage("es");
  });

  it("waits for the input to appear after navigating", async () => {
    document.body.replaceChildren();
    mount();
    const navigate = vi.fn(async () => { setTimeout(() => document.body.insertAdjacentHTML("beforeend", box), 20); });
    await focusSearch(navigate);
    expect(document.activeElement.type).toBe("search");
  });

  it("gives up without error if the input never appears", async () => {
    document.body.replaceChildren();
    mount();
    await expect(focusSearch(async () => {}, 30)).resolves.toBeUndefined();
  });
});

describe("placement", () => {
  const media = (matches) => ({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() });

  it("mobile: nav child of body; desktop: inside the header strip before the language switch", () => {
    const nav = mount();
    vi.stubGlobal("matchMedia", () => media(true));
    placeNav(nav);
    expect(nav.parentElement).toBe(document.body);
    vi.stubGlobal("matchMedia", () => media(false));
    placeNav(nav);
    expect(nav.parentElement.classList.contains("topstrip")).toBe(true);
    expect(nav.nextElementSibling.id).toBe("lang-switch");
  });

  it("hides with data-keyboard when the visual viewport shrinks by more than 150 px", () => {
    const listeners = [];
    const vv = { height: 800, addEventListener: (_, f) => listeners.push(f), removeEventListener: vi.fn() };
    vi.stubGlobal("visualViewport", vv);
    window.visualViewport = vv;
    window.innerHeight = 800;
    watchKeyboard();
    expect(document.documentElement.hasAttribute("data-keyboard")).toBe(false);
    vv.height = 480;
    listeners.forEach((f) => f());
    expect(document.documentElement.hasAttribute("data-keyboard")).toBe(true);
    vv.height = 790;
    listeners.forEach((f) => f());
    expect(document.documentElement.hasAttribute("data-keyboard")).toBe(false);
  });
});

describe("keyboard vs pinch zoom", () => {
  it("does not hide the bar on pinch zoom, but does with a focused text field", () => {
    const listeners = [];
    const vv = { height: 400, scale: 2, addEventListener: (_, f) => listeners.push(f), removeEventListener: vi.fn() };
    window.visualViewport = vv;
    window.innerHeight = 800;
    document.activeElement?.blur?.();
    watchKeyboard();
    expect(document.documentElement.hasAttribute("data-keyboard")).toBe(false);
    document.body.insertAdjacentHTML("beforeend", '<input id="kb-in">');
    document.getElementById("kb-in").focus();
    listeners.forEach((f) => f());
    expect(document.documentElement.hasAttribute("data-keyboard")).toBe(true);
    document.documentElement.removeAttribute("data-keyboard");
  });
});

describe("CSS", () => {
  const css = readFileSync("web/src/styles.css", "utf8");
  it("fixed bar with safe-area, tokens and a 4-column grid; other layers reserve space", () => {
    expect(css).toContain("env(safe-area-inset-bottom)");
    expect(css).toContain("repeat(4, 1fr)");
    expect(css).toContain("--nav-offset");
    expect(readFileSync("web/src/tokens.generated.css", "utf8")).toContain("--nav-h: 3rem");
  });
});
