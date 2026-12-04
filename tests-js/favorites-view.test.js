// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { favorites } from "../web/src/favorites.js";
import { paintFavorites } from "../web/src/favorites-view.js";
import { mountToast } from "../web/src/toast.js";
import { setLanguage } from "../web/src/i18n.js";
import es from "../web/src/locales/es.json";

const bands = [{ slug: "los-uno", name: "Los Uno" }, { slug: "los-dos", name: "Los Dos" }];
const data = { concerts: [
  { band: { slug: "los-uno", name: "Los Uno" }, date: "2099-05-02", city: "Madrid", status: "confirmed" },
  { band: { slug: "los-uno", name: "Los Uno" }, date: "2099-04-01", city: "Sevilla", status: "confirmed" },
] };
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
});

describe("favorites view: BOLO-75 states", () => {
  it("skips cancelled and postponed concerts but not venue_changed", () => {
    const statusData = { concerts: [
      { band: { slug: "los-uno", name: "Los Uno" }, date: "2099-01-01", city: "Cancelada", status: "cancelled" },
      { band: { slug: "los-uno", name: "Los Uno" }, date: "2099-01-02", city: "Aplazada", status: "postponed" },
      { band: { slug: "los-uno", name: "Los Uno" }, date: "2099-01-03", city: "Nueva sala", status: "venue_changed" },
    ] };
    favorites.add("los-uno");
    const c = document.createElement("div");
    document.body.replaceChildren(c);
    paintFavorites(c, { bands, data: statusData, state: {} });
    const text = c.querySelector(".favorite-next").textContent;
    expect(text).toContain("Nueva sala");
  });
});
