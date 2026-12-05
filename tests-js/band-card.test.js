// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { setLanguage } from "../web/src/i18n.js";
import { refreshRoute, renderRoute } from "../web/src/app.js";
import { FetchError } from "../web/src/api.js";
import { renderBandCard } from "../web/src/render.js";

const es = JSON.parse(readFileSync("web/src/locales/es.json", "utf-8"));
const en = JSON.parse(readFileSync("web/src/locales/en.json", "utf-8"));
const storage = { getItem: () => null, setItem() {} };
const STYLES = [{ slug: "rock", name: { es: "Rock", en: "Rock" } }, { slug: "punk", name: { es: "Punk", en: "Punk!" } }];
const concert = (city) => ({ date: "2027-03-01", time: "21:00", city, venue: "Sala", ticket_url: null,
  source: "https://example.org/a", checked_on: "2026-12-02", band: { slug: "los-uno", name: "Los Uno" } });
const band = { slug: "los-uno", name: "Los Uno", styles: { primary: "punk", secondary: ["rock"] } };

function fakeApi(overrides = {}) {
  return {
    fetchBand: async (slug) => {
      if (slug !== "los-uno") throw new FetchError("nf", "notfound", 404);
      return { ...band, concerts: [concert("Vigo")], sources: [], related: [] };
    },
    fetchStyles: async () => ({ styles: STYLES }),
    ...overrides,
  };
}

let listing, extras;
beforeEach(() => {
  setLanguage("es", { storage });
  history.replaceState(null, "", "/");
  document.head.innerHTML = "";
  document.body.innerHTML = '<h1><span data-i18n="heading">x</span></h1><div id="listing"></div><nav id="extras"></nav>';
  listing = document.getElementById("listing");
  extras = document.getElementById("extras");
});

describe("renderBandCard", () => {
  it("shows the name and style links, primary first", () => {
    const card = renderBandCard(band, STYLES);
    expect(card.querySelector("h2").textContent).toBe("Los Uno");
    const links = [...card.querySelectorAll("a[data-link]")];
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["/styles/punk", "/styles/rock"]);
    expect(links[0].textContent).toBe("Punk");
  });

  it("uses the active language and falls back to the slug", () => {
    setLanguage("en", { storage });
    expect(renderBandCard(band, STYLES).querySelector("a").textContent).toBe("Punk!");
    expect(renderBandCard(band, null).querySelector("a").textContent).toBe("punk");
  });

  it("without styles paints no list", () => {
    const card = renderBandCard({ slug: "x", name: "X" }, STYLES);
    expect(card.querySelector("ul")).toBeNull();
  });

  it("inserts names as text, not HTML", () => {
    const card = renderBandCard({ slug: "x", name: "<script>alert(1)</script>" }, []);
    expect(card.querySelector("script")).toBeNull();
    expect(card.querySelector("h2").textContent).toBe("<script>alert(1)</script>");
  });
});

describe("band route", () => {
  it("card before the listing content, calendar reused, only the band's concerts", async () => {
    await renderRoute({ listing, extras }, { name: "band", slug: "los-uno" }, fakeApi());
    expect(listing.firstElementChild.classList.contains("band-card")).toBe(true);
    expect(listing.querySelector(".calendar, [class*=calendar]")).toBeTruthy();
    expect(listing.querySelector("ul#concerts").textContent).toContain("Vigo");
  });

  it("language change repaints the card", async () => {
    await renderRoute({ listing, extras }, { name: "band", slug: "los-uno" }, fakeApi());
    setLanguage("en", { storage });
    refreshRoute({ listing, extras });
    expect(listing.querySelector(".band-card a").textContent).toBe("Punk!");
    expect(document.title).toBe(en.bandTitle.replace("{{band}}", "Los Uno"));
  });

  it("failed fetchStyles: card with slugs and concerts still painted", async () => {
    const api = fakeApi({ fetchStyles: async () => { throw new FetchError("x", "server", 500); } });
    await renderRoute({ listing, extras }, { name: "band", slug: "los-uno" }, api);
    expect(listing.querySelector(".band-card a").textContent).toBe("punk");
    expect(listing.querySelector("ul#concerts").textContent).toContain("Vigo");
  });

  it("band without upcoming concerts: message, card, no calendar", async () => {
    const api = fakeApi({ fetchBand: async () => ({ ...band, concerts: [], sources: [], related: [] }) });
    await renderRoute({ listing, extras }, { name: "band", slug: "los-uno" }, api);
    expect(listing.querySelector(".band-card")).toBeTruthy();
    expect(listing.querySelector("#no-concerts").hidden).toBe(false);
    expect(listing.querySelector("#no-concerts").textContent).toBe(es.noConcertsBand);
    expect(listing.querySelector(".calendar")).toBeNull();
  });

  it("unknown band: specific text, link home, no card", async () => {
    await renderRoute({ listing, extras }, { name: "band", slug: "nada" }, fakeApi());
    expect(document.title).toBe(es.notFoundTitle);
    expect(listing.querySelector(".empty").textContent).toBe(es.bandNotFoundText);
    expect(listing.querySelector('a[data-link][href="/"]')).toBeTruthy();
    expect(listing.querySelector(".band-card")).toBeNull();
  });

  it("navigating to home leaves no card behind", async () => {
    await renderRoute({ listing, extras }, { name: "band", slug: "los-uno" }, fakeApi());
    await renderRoute({ listing, extras }, { name: "home" }, { ...fakeApi(), fetchConcerts: async () => ({ concerts: [concert("Vigo")], sources: [] }), fetchBands: async () => ({ bands: [] }) });
    expect(document.querySelector(".band-card")).toBeNull();
  });
});

describe("band card heart", () => {
  it("has a favorite button for the band", () => {
    const card = renderBandCard(band, STYLES);
    const heart = card.querySelector("button.fav");
    expect(heart.dataset.slug).toBe("los-uno");
  });
});

describe("renderBandCard: perfil (BOLO-71)", () => {
  const profile = { website: "https://itaca.example", social: { spotify: "https://open.spotify.com/artist/x", bandcamp: "https://itaca.bandcamp.com" },
    bio: { es: "Banda de prueba", en: "Test band." } };

  it("without profile data it has only the avatar", () => {
    const card = renderBandCard(band, STYLES);
    expect(card.querySelector(".band-bio")).toBeNull();
    expect(card.querySelector(".band-links")).toBeNull();
    expect(card.querySelector(".band-avatar").textContent).toBe("LU");
  });

  it("avatar is decorative, uses a hue class and no inline style or images", () => {
    const card = renderBandCard({ ...band, ...profile }, STYLES);
    const avatar = card.querySelector(".band-avatar");
    expect(avatar.getAttribute("aria-hidden")).toBe("true");
    expect(avatar.className).toMatch(/\bhue-\d{1,2}\b/);
    expect(card.querySelector("[style]")).toBeNull();
    expect(card.querySelector("img, iframe")).toBeNull();
  });

  it("shows the bio only in the current language", () => {
    expect(renderBandCard({ ...band, ...profile }, STYLES).querySelector(".band-bio").textContent).toBe("Banda de prueba");
    setLanguage("en", { storage });
    expect(renderBandCard({ ...band, ...profile }, STYLES).querySelector(".band-bio").textContent).toBe("Test band.");
    expect(renderBandCard({ ...band, bio: { es: "Solo es" } }, STYLES).querySelector(".band-bio")).toBeNull();
  });

  it("links open in a new tab with rel and an accessible name that starts with the visible text", () => {
    const card = renderBandCard({ ...band, ...profile }, STYLES);
    const links = [...card.querySelectorAll("ul.band-links a")];
    expect(links.map((a) => a.textContent)).toEqual(["Web oficial", "Spotify", "Bandcamp"]);
    for (const a of links) {
      expect(a.getAttribute("target")).toBe("_blank");
      expect(a.getAttribute("rel")).toBe("noopener noreferrer");
      expect(a.getAttribute("href").startsWith("https://")).toBe(true);
      expect(a.getAttribute("aria-label").startsWith(a.textContent)).toBe(true);
      expect(a.getAttribute("aria-label")).toContain("Los Uno");
    }
  });

  it("ignores non-https links and unknown keys, and never injects HTML", () => {
    const card = renderBandCard({ ...band, website: "javascript:alert(1)", social: { spotify: "http://x", tiktok: "https://t.co" }, bio: { es: "<b>x</b>" } }, STYLES);
    expect(card.querySelector(".band-links")).toBeNull();
    expect(card.querySelector("b")).toBeNull();
  });

  it("has no axe-detectable structure problems", async () => {
    const { default: axe } = await import("axe-core");
    document.body.replaceChildren(renderBandCard({ ...band, ...profile }, STYLES));
    const result = await axe.run(document.body, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  });
});
