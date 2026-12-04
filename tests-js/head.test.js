// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { setLanguage } from "../web/src/i18n.js";
import { applyHead, setHeadContext } from "../web/src/head.js";

const metaOf = (sel) => document.head.querySelector(sel)?.getAttribute("content");
const es = JSON.parse(readFileSync("web/src/locales/es.json", "utf-8"));
const en = JSON.parse(readFileSync("web/src/locales/en.json", "utf-8"));
const storage = { getItem: () => null, setItem() {} };

beforeEach(() => {
  document.head.innerHTML = `<meta name="description" content=""><meta property="og:title" content="">
    <meta property="og:description" content=""><meta property="og:url" content=""><meta name="twitter:title" content="">
    <meta name="twitter:description" content=""><link rel="canonical" href="">`;
  document.body.innerHTML = '<h1><span data-i18n="heading">x</span></h1>';
  setLanguage("es", { storage });
});

describe("head per route", () => {
  it("home is generic", () => {
    setHeadContext({ route: { name: "home" } });
    applyHead();
    expect(document.title).toBe(es.pageTitle);
    expect(document.querySelector("h1 span").textContent).toBe(es.heading);
  });

  it("concert: title, canonical and h1 from the name", () => {
    setHeadContext({ route: { name: "concert", slug: "a-b" }, name: "Banda en Cadiz (2027-03-01)" });
    applyHead();
    expect(document.title).toContain("Banda en Cadiz");
    expect(document.head.querySelector('link[rel="canonical"]').getAttribute("href")).toMatch(/\/conciertos\/a-b$/);
    expect(document.querySelector("h1 span").textContent).toContain("Banda en Cadiz");
  });

  it("band interpolates the name in es and en and keeps it when switching language", () => {
    setHeadContext({ route: { name: "band", slug: "otra-banda" }, name: "Otra Banda" });
    applyHead();
    expect(document.title).toBe(es.bandTitle.replace("{{band}}", "Otra Banda"));
    expect(metaOf('meta[name="description"]')).toContain("Otra Banda");
    expect(metaOf('meta[property="og:title"]')).toBe(document.title);
    expect(metaOf('meta[name="twitter:title"]')).toBe(document.title);
    expect(metaOf('meta[property="og:url"]')).toMatch(/\/bands\/otra-banda$/);
    expect(document.querySelector('link[rel="canonical"]').getAttribute("href")).toMatch(/\/bands\/otra-banda$/);
    setLanguage("en", { storage });
    applyHead();
    expect(document.title).toBe(en.bandTitle.replace("{{band}}", "Otra Banda"));
    expect(document.querySelector("h1 span").textContent).toBe(en.bandHeading.replace("{{band}}", "Otra Banda"));
  });

  it("style uses the style name and notfound has its own title", () => {
    setHeadContext({ route: { name: "style", slug: "punk" }, name: "Punk" });
    applyHead();
    expect(document.title).toContain("Punk");
    setHeadContext({ route: { name: "notfound" } });
    applyHead();
    expect(document.title).toBe(es.notFoundTitle);
  });
});

describe("accessibility head", () => {
  it("sets title, canonical and no noindex", () => {
    setHeadContext({ route: { name: "accessibility" } });
    applyHead();
    expect(document.title).toBe(es.accessibilityTitle);
    expect(document.head.querySelector('link[rel="canonical"]').getAttribute("href")).toMatch(/\/accesibilidad$/);
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
  });
});

describe("favorites head", () => {
  it("sets title, canonical and noindex, and removes the noindex on other routes", () => {
    setHeadContext({ route: { name: "favorites" } });
    applyHead();
    applyHead(); // idempotent: a single meta
    expect(document.title).toBe(es.favoritesTitle);
    expect(document.querySelector("h1 span").textContent).toBe(es.favoritesHeading);
    expect(document.head.querySelector('link[rel="canonical"]').getAttribute("href")).toMatch(/\/favorites$/);
    expect(document.head.querySelectorAll('meta[name="robots"][content="noindex"]')).toHaveLength(1);
    setHeadContext({ route: { name: "home" } });
    applyHead();
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
  });
});

describe("head per language in the URL (BOLO-72)", () => {
  const hreflangs = () => [...document.head.querySelectorAll('link[rel="alternate"][hreflang]')].map((l) => [l.getAttribute("hreflang"), l.getAttribute("href")]);

  it("es: self canonical and 3 hreflang", () => {
    setHeadContext({ route: { name: "band", slug: "x" }, name: "X" });
    applyHead();
    expect(document.head.querySelector('link[rel="canonical"]').getAttribute("href")).toMatch(/\/bands\/x$/);
    expect(hreflangs().map(([l]) => l)).toEqual(["es", "en", "x-default"]);
  });

  it("en: canonical with /en, no duplicated hreflang when the route changes", () => {
    setLanguage("en", { storage });
    setHeadContext({ route: { name: "band", slug: "x" }, name: "X" });
    applyHead();
    applyHead();
    setHeadContext({ route: { name: "style", slug: "punk" }, name: "Punk" });
    applyHead();
    expect(document.head.querySelector('link[rel="canonical"]').getAttribute("href")).toMatch(/\/en\/styles\/punk$/);
    expect(hreflangs()).toEqual([
      ["es", expect.stringMatching(/^https:\/\/[^/]+\/styles\/punk$/)],
      ["en", expect.stringMatching(/^https:\/\/[^/]+\/en\/styles\/punk$/)],
      ["x-default", expect.stringMatching(/^https:\/\/[^/]+\/styles\/punk$/)],
    ]);
    expect(metaOf('meta[property="og:url"]')).toMatch(/\/en\/styles\/punk$/);
  });

  it("home en canonical is /en; favorites and notfound have no hreflang", () => {
    setLanguage("en", { storage });
    setHeadContext({ route: { name: "home" } });
    applyHead();
    expect(document.head.querySelector('link[rel="canonical"]').getAttribute("href")).toMatch(/\/en$/);
    setHeadContext({ route: { name: "favorites" } });
    applyHead();
    expect(hreflangs()).toEqual([]);
    setHeadContext({ route: { name: "notfound" } });
    applyHead();
    expect(hreflangs()).toEqual([]);
  });
});
