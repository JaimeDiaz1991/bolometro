// @vitest-environment happy-dom
// Favorites accessibility: structural checks and axe-core (no contrast: happy-dom computes no styles;
// contrast is covered by theme-contrast.test.js).
import axe from "axe-core";
import { afterEach, describe, expect, it } from "vitest";
import { fakeStorage, mountApp, unmountApp } from "./helpers/favorites-e2e.js";

let ctx;
afterEach(() => unmountApp(ctx));

const KEY = "bolometro.favorites.v1";
const withFavs = (...slugs) => fakeStorage({ [KEY]: JSON.stringify({ v: 1, slugs }) });

describe("hearts structure", () => {
  it("every button is type=button with aria-pressed, the band name and a hidden glyph", async () => {
    ctx = await mountApp({ path: "/" });
    const hearts = [...document.querySelectorAll("button.fav")];
    expect(hearts.length).toBeGreaterThan(3);
    for (const b of hearts) {
      expect(b.type).toBe("button");
      expect(["true", "false"]).toContain(b.getAttribute("aria-pressed"));
      expect(b.getAttribute("aria-label")).toContain(b.dataset.name);
      expect(b.firstChild.getAttribute("aria-hidden")).toBe("true");
    }
  });

  it("accessible names are unique per band and change with the state", async () => {
    ctx = await mountApp({ path: "/favorites" });
    const labels = (slug) => new Set(ctx.hearts(slug).map((b) => b.getAttribute("aria-label")));
    expect(labels("uno").size).toBe(1);
    const all = [...document.querySelectorAll("button.fav")].map((b) => b.getAttribute("aria-label"));
    const bySlug = new Set([...document.querySelectorAll("button.fav")].map((b) => b.dataset.slug));
    expect(new Set(all).size).toBe(bySlug.size);
    const before = ctx.heart("uno").getAttribute("aria-label");
    ctx.heart("uno").click();
    expect(ctx.heart("uno").getAttribute("aria-label")).not.toBe(before);
  });
});

describe("toast", () => {
  it("is an atomic role=status region and becomes alert on error", async () => {
    ctx = await mountApp({ path: "/bands/uno" });
    const box = ctx.toast();
    expect(box.getAttribute("role")).toBe("status");
    expect(box.getAttribute("aria-atomic")).toBe("true");
    ctx.listing.querySelector(".band-card button.fav").click();
    expect(box.querySelector("button.toast-action").type).toBe("button"); // deshacer alcanzable por teclado
    unmountApp(ctx);
    ctx = await mountApp({ path: "/bands/uno", storage: fakeStorage({}, "full") });
    ctx.listing.querySelector(".band-card button.fav").click();
    expect(ctx.toast().getAttribute("role")).toBe("alert");
  });
});

describe("/favorites page", () => {
  it("one h1, h2 headings, ul/li and an aria-live counter", async () => {
    ctx = await mountApp({ path: "/favorites", storage: withFavs("uno", "dos") });
    expect(document.querySelectorAll("h1").length).toBe(1);
    const headings = [...ctx.listing.querySelectorAll("h1, h2, h3:not(.month-heading):not(.band):not(.dates-month-title)")].map((h) => h.tagName);
    expect(headings.every((h) => h === "H2")).toBe(true); // the page h1 lives outside the listing
    expect(ctx.listing.querySelector(".favorite-bands ul").children.length).toBe(2);
    expect([...ctx.listing.querySelector(".favorite-bands ul").children].every((li) => li.tagName === "LI")).toBe(true);
    expect(ctx.listing.querySelector(".favorite-bands .count")).toBeNull();
  });

  it("after removing, focus goes to the heading or the empty message (not lost on body)", async () => {
    ctx = await mountApp({ path: "/favorites", storage: withFavs("uno", "dos") });
    ctx.heart("uno", ctx.listing).click();
    expect(document.activeElement).toBe(ctx.listing.querySelector("#favorites-heading"));
    ctx.heart("dos", ctx.listing).click();
    expect(document.activeElement).toBe(ctx.listing.querySelector("#favorites-empty"));
  });
});

describe("axe-core", () => {
  // Without color-contrast (no styles) or region (the test fragment is not a full page)
  const run = async () => {
    document.documentElement.lang = "es";
    document.title = "Bolometro";
    const result = await axe.run(document, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
  };

  it.each([
    ["listing", "/", undefined],
    ["band page", "/bands/uno", undefined],
    ["/favorites without favorites", "/favorites", undefined],
    ["/favorites with favorites", "/favorites", ["uno", "dos"]],
    ["/favorites with a shared link", "/favorites?g=uno,dos,fantasma", undefined],
  ])("no violations in %s", async (_name, path, slugs) => {
    ctx = await mountApp({ path, storage: slugs ? withFavs(...slugs) : fakeStorage() });
    expect(await run()).toEqual([]);
  });

  it("no violations with the toast open", async () => {
    ctx = await mountApp({ path: "/bands/uno" });
    ctx.listing.querySelector(".band-card button.fav").click();
    expect(await run()).toEqual([]);
  });
});
