// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { renderRoute } from "../web/src/app.js";
import { parseRoute, startRouter } from "../web/src/router.js";
import { setLanguage } from "../web/src/i18n.js";

const storage = { getItem: () => null, setItem() {} };
const STYLES = [{ slug: "rock", name: { es: "Rock", en: "Rock" } }, { slug: "punk", name: { es: "Punk", en: "Punk" }, parent: "rock" }];
const BANDS = [{ slug: "uno", name: "Uno", styles: { primary: "rock", secondary: [] } }, { slug: "dos", name: "Dos", styles: { primary: "punk", secondary: [] } }];
const api = {
  fetchConcerts: async () => ({ concerts: [], sources: [] }),
  fetchBand: async (slug) => ({ slug, name: slug, concerts: [], sources: [], styles: { primary: "rock" },
    related: [{ slug: "dos", name: "Dos", styles: { primary: "punk", secondary: [] } }] }),
  fetchStyles: async () => ({ styles: STYLES }),
  fetchBands: async () => ({ bands: BANDS }),
};

let stop, listing, extras;
const settle = () => new Promise((r) => setTimeout(r, 20));
beforeEach(() => {
  setLanguage("es", { storage });
  history.replaceState(null, "", "/bands/uno");
  document.body.innerHTML = "<h1>t</h1><div id='listing'></div><nav id='extras'></nav>";
  listing = document.getElementById("listing");
  extras = document.getElementById("extras");
  stop = startRouter((route) => renderRoute({ listing, extras }, route, api, { focus: true }));
});
afterEach(() => stop());

describe("cross navigation band <-> style", () => {
  it("related -> style -> band -> back, focus on the h1", async () => {
    await renderRoute({ listing, extras }, parseRoute(location.pathname), api);
    extras.querySelector('.band-styles a[href="/styles/punk"]').click();
    await settle();
    expect(location.pathname).toBe("/styles/punk");
    expect(document.activeElement).toBe(document.querySelector("h1"));
    extras.querySelector('a[href="/bands/dos"]').click();
    await settle();
    expect(location.pathname).toBe("/bands/dos");
    history.back();
    await settle();
    expect(location.pathname).toBe("/styles/punk");
    expect(extras.querySelector('a[href="/styles/rock"]')).toBeTruthy();
  });
});
