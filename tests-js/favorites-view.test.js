// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { favorites } from "../web/src/favorites.js";
import { paintFavorites, renderFavoritesSkeleton } from "../web/src/favorites-view.js";
import { mountToast } from "../web/src/toast.js";
import { setLanguage } from "../web/src/i18n.js";
import es from "../web/src/locales/es.json";

const bands = [{ slug: "los-uno", name: "Los Uno" }, { slug: "los-dos", name: "Los Dos" }];
const data = { concerts: [
  { band: { slug: "los-uno", name: "Los Uno" }, date: "2099-05-02", city: "Madrid", status: "confirmed" },
  { band: { slug: "los-uno", name: "Los Uno" }, date: "2099-04-01", city: "Sevilla", status: "confirmed" },
] };
// Shape of /api/bands?ids= (nextConcert comes inside the band)
const withNext = (nextConcert, name = "Los Uno") => [{ slug: "los-uno", name, nextConcert }];
const paint = () => {
  const c = document.createElement("div");
  document.body.replaceChildren(c);
  mountToast();
  paintFavorites(c, { bands, data, state: {} });
  return c;
};

beforeEach(() => {
  setLanguage("es", { storage: null });
  localStorage.clear();
  favorites.list().forEach((s) => favorites.remove(s));
});

describe("favorites view", () => {
  it("shows the next concert under each favorite band", () => {
    favorites.add("los-uno");
    const li = paint().querySelector(".favorite-bands li");
    expect(li.querySelector(".favorite-next").textContent).toContain("Sevilla");
  });
  it("says there is no next concert for a band without dates", () => {
    favorites.add("los-dos");
    const li = paint().querySelector(".favorite-bands li");
    expect(li.querySelector(".favorite-next").textContent).toBe(es.favoritesNoNext);
  });
  it("shows suggestions when empty", () => {
    const c = paint();
    expect(c.querySelector("#favorites-empty")).not.toBeNull();
    expect(c.querySelectorAll(".directory li").length).toBe(2);
  });
  it("removes from the list and undoes from the toast", () => {
    favorites.add("los-uno");
    const c = paint();
    c.querySelector("button.fav").click();
    expect(favorites.has("los-uno")).toBe(false);
    document.querySelector(".toast-action").click();
    expect(favorites.has("los-uno")).toBe(true);
  });
  it("shows the new text when favorites have no concerts", () => {
    favorites.add("los-dos");
    expect(paint().textContent).toContain(es.noConcertsFavorites);
  });

  it("draws avatar, name, date, city and https ticket link from nextConcert", () => {
    favorites.add("los-uno");
    const c = document.createElement("div");
    paintFavorites(c, { bands: withNext({ date: "2099-04-01", city: "Sevilla", venue: "Sala", ticket_url: "https://t.example/x" }), data: null, state: {} });
    const li = c.querySelector(".favorite-bands li");
    expect(li.querySelector(".favorite-avatar").textContent).toBe("L");
    expect(li.querySelector(".favorite-avatar").getAttribute("aria-hidden")).toBe("true");
    expect(li.querySelector(".favorite-next").textContent).toContain("Sevilla");
    const a = li.querySelector("a.tickets");
    expect(a.href).toBe("https://t.example/x");
    expect(a.rel).toContain("noopener");
  });
  it("discards http and javascript ticket urls, and respects sold out", () => {
    favorites.add("los-uno");
    for (const url of ["http://t.example", "javascript:alert(1)"]) {
      const c = document.createElement("div");
      paintFavorites(c, { bands: withNext({ date: "2099-04-01", city: "X", ticket_url: url }), data: null, state: {} });
      expect(c.querySelector("a.tickets")).toBeNull();
    }
    const c = document.createElement("div");
    paintFavorites(c, { bands: withNext({ date: "2099-04-01", city: "X", ticket_url: "https://t.example", status: "sold_out" }), data: null, state: {} });
    expect(c.querySelector("a.tickets.secondary").textContent).toBe(es.ticketsSoldOut);
  });
  it("band without nextConcert says no next concert", () => {
    favorites.add("los-uno");
    const c = document.createElement("div");
    paintFavorites(c, { bands: [{ slug: "los-uno", name: "Los Uno", nextConcert: null }], data: null, state: {} });
    expect(c.querySelector(".favorite-next").textContent).toBe(es.favoritesNoNext);
  });
  it("paints names as text, never as HTML", () => {
    favorites.add("los-uno");
    const c = document.createElement("div");
    paintFavorites(c, { bands: withNext(null, "<img src=x onerror=alert(1)>"), data: null, state: {} });
    expect(c.querySelector("img")).toBeNull();
    expect(c.querySelector(".favorite-info a").textContent).toBe("<img src=x onerror=alert(1)>");
  });
  it("skeleton is aria-hidden and busy", () => {
    const c = document.createElement("div");
    renderFavoritesSkeleton(c, 3);
    expect(c.querySelectorAll(".skeleton").length).toBe(3);
    expect(c.querySelector("ul").getAttribute("aria-hidden")).toBe("true");
  });
});
