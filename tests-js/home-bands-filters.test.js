// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { favorites } from "../web/src/favorites.js";
import { setLanguage } from "../web/src/i18n.js";
import { refreshRoute, renderRoute } from "../web/src/app.js";

const es = JSON.parse(readFileSync("web/src/locales/es.json", "utf-8"));
const en = JSON.parse(readFileSync("web/src/locales/en.json", "utf-8"));
const storage = { getItem: () => null, setItem() {} };
const concert = (name, city, date) => ({ date, time: "21:00", city, venue: "Sala", ticket_url: null,
  source: "https://example.org/a", checked_on: "2026-12-02", band: { slug: name.toLowerCase().replace(" ", "-"), name } });
const CONCERTS = [concert("Ginebras", "Madrid", "2027-03-05"), concert("Los Dos", "Vigo", "2027-03-10"),
  concert("Los Tres", "Madrid", "2027-04-02")];
const BANDS = ["Ginebras", "Los Dos", "Los Tres", "Sin Fecha"].map((name) => ({ slug: name.toLowerCase().replace(" ", "-"), name, styles: { primary: "rock", secondary: [] } }));
const STYLES = [{ slug: "rock", name: { es: "Rock", en: "Rock" } }, { slug: "metal", name: { es: "Metal", en: "Metal" } }];
const api = {
  fetchConcerts: async (q = {}) => ({ concerts: q.style === "metal" ? [] : CONCERTS, sources: [] }),
  fetchStyles: async () => ({ styles: STYLES }),
  fetchBands: async () => ({ bands: BANDS }),
};
let listing, extras;
const slugs = () => [...extras.querySelectorAll(".directory li > a")].map((a) => a.getAttribute("href").replace(/^.*\/bands\//, ""));
const count = () => extras.querySelector(".directory .count").textContent;
const heading = () => extras.querySelector(".directory h2").textContent;
const choose = (id, value) => {
  const select = listing.querySelector(id);
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
};
const home = async (search = "") => {
  history.replaceState(null, "", `/${search}`);
  await renderRoute({ listing, extras }, { name: "home" }, api);
};

beforeEach(() => {
  setLanguage("es", { storage });
  favorites.list().forEach((slug) => favorites.remove(slug));
  document.head.innerHTML = "";
  document.body.innerHTML = '<h1><span data-i18n="heading">x</span></h1><div id="listing"></div><nav id="extras"></nav>';
  listing = document.getElementById("listing");
  extras = document.getElementById("extras");
});

describe("home: the bands block follows the filters", () => {
  it("without filters lists every band, even without concerts", async () => {
    await home();
    expect(slugs()).toEqual(["ginebras", "los-dos", "los-tres", "sin-fecha"]);
    expect(heading()).toBe(es.bandsHeading);
  });

  it("city + month from the URL", async () => {
    await home("?ciudad=Madrid&mes=2027-03");
    expect(slugs()).toEqual(["ginebras"]);
    expect(count()).toBe("1 grupo");
    expect(heading()).toBe(es.bandsHeadingFiltered);
  });

  it("changing the city repaints the directory without reloading", async () => {
    await home();
    choose("#filter-city", "Vigo");
    expect(slugs()).toEqual(["los-dos"]);
    choose("#filter-city", "");
    expect(slugs()).toHaveLength(4);
  });

  it("a style without concerts shows the block with 0 bands and no list", async () => {
    await home("?estilo=metal");
    expect(count()).toBe("0 grupos");
    expect(extras.querySelector(".directory ul")).toBeNull();
  });

  it("?q= narrows the bands", async () => {
    await home("?q=ginebras");
    expect(slugs()).toEqual(["ginebras"]);
  });

  it("?fav=1 narrows the bands to the favorite ones", async () => {
    favorites.add("los-dos");
    await home("?fav=1");
    expect(slugs()).toEqual(["los-dos"]);
  });

  it("selecting a calendar day narrows the bands and clearing it restores them", async () => {
    await home();
    listing.querySelector('button.has-concert[data-date="2027-03-10"]').click();
    expect(slugs()).toEqual(["los-dos"]);
    listing.querySelector("button.clear-day").click();
    expect(slugs()).toHaveLength(4);
    expect(heading()).toBe(es.bandsHeading);
  });

  it("a language change keeps the filtering and translates the title", async () => {
    await home("?ciudad=Madrid");
    setLanguage("en", { storage });
    refreshRoute({ listing, extras });
    expect(slugs()).toEqual(["ginebras", "los-tres"]);
    expect(heading()).toBe(en.bandsHeadingFiltered);
  });
});
