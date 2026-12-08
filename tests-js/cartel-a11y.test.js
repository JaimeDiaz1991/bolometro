// @vitest-environment happy-dom
// Poster 7/7 (BOLO-112): focus, reduced motion, headings, live regions and font preload
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadAndRender } from "../web/src/app.js";
import { setLanguage } from "../web/src/i18n.js";
import es from "../web/src/locales/es.json";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(root, path), "utf8");
const CSS = read("web/src/styles.css").replace(/\/\*[\s\S]*?\*\//g, "");
const HTML = read("web/index.html");

/** The CSS without the blocks whose header matches `header` (braces balanced). */
function without(css, header) {
  let out = css;
  for (let m = out.match(header); m; m = out.match(header)) {
    let i = out.indexOf("{", m.index) + 1;
    for (let depth = 1; depth > 0; i++) depth += out[i] === "{" ? 1 : out[i] === "}" ? -1 : 0;
    out = out.slice(0, m.index) + out.slice(i);
  }
  return out;
}

describe("poster CSS", () => {
  it("has one global focus ring built from tokens", () => {
    expect(CSS).toMatch(/\n:focus-visible\s*\{\s*outline: var\(--focus-width\) solid var\(--red\); outline-offset: var\(--focus-offset\); \}/);
    expect(CSS).not.toMatch(/outline-offset: 2px; \}\n(?![\s\S]*highlight)[^\n]*focus-visible/);
    const rings = CSS.match(/[^\n]*:focus-visible[^{\n]*\{[^}]*outline: 3px[^}]*\}/g) ?? [];
    expect(rings).toEqual([]);
    const tokens = JSON.parse(read("tokens/size.tokens.json")).size;
    expect(tokens["focus-width"].$value).toBe("3px");
    expect(tokens["focus-offset"].$value).toBe("3px");
  });

  it.each([".build-info", "div.empty", ".featured-date"])("uses a paper ring inside %s (ink background)", (box) => {
    const rule = CSS.match(/[^{}]*\{\s*outline-color: var\(--paper\);\s*\}/)?.[0] ?? "";
    expect(rule).toContain(`${box} :focus-visible`);
  });

  it("only tilts the stamps and animates when motion is welcome", () => {
    const still = without(without(CSS, /@media \(prefers-reduced-motion: (no-preference|reduce)\)[^{]*\{/), /@keyframes[^{]*\{/);
    expect(still).not.toMatch(/rotate\(|[\s;{]rotate:/);
    // "animation-name: none" switches an animation off, it is not motion
    expect(still.replaceAll("animation-name: none;", "")).not.toMatch(/[\s;{](animation|transition)(-[a-z]+)?:/);
    expect(CSS).toMatch(/\.stamp \{ rotate: -4deg; \}/);
    expect(CSS).toMatch(/\.featured-stamp \{ rotate: -3deg; \}/);
  });

  it("paints the grain only as the body background and keeps the chips scrollable", () => {
    expect(CSS.match(/grain\.svg/g)).toHaveLength(1);
    expect(CSS).toMatch(/background-image: url\("\/grain\.svg"\)/);
    expect(CSS).toMatch(/\.style-chips \{[^}]*overflow-x: auto/);
  });
});

describe("layout defects found with e2e", () => {
  it("keeps the top strip above the wordmark and the band name from being squeezed", () => {
    expect(CSS).toMatch(/\.topstrip \{ position: relative; z-index: 1; \}/);
    expect(CSS).toContain("grid-template-columns: auto minmax(0, 1fr) fit-content(40%) auto");
  });

  it("gives small controls the minimum target height", () => {
    expect(CSS).toMatch(/\.provenance a \{[^}]*min-height: var\(--target-min\)/);
    expect(CSS).toMatch(/\.subscribe-copy \{ min-height: var\(--target\); \}/);
  });
});

describe("index.html", () => {
  const doc = new DOMParser().parseFromString(HTML.replace(/<script[^>]*><\/script>/g, ""), "text/html");

  it("preloads exactly the three first-paint fonts", () => {
    const links = [...doc.querySelectorAll('link[rel="preload"]')];
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["anton-latin-400", "archivo-latin-400", "archivo-latin-800"]
      .map((name) => `/fonts/${name}-normal.woff2`));
    for (const link of links) {
      expect(link.getAttribute("as")).toBe("font");
      expect(link.getAttribute("type")).toBe("font/woff2");
      expect(link.hasAttribute("crossorigin")).toBe(true);
    }
  });

  it("ships the filter live region empty in the document", () => {
    const region = doc.getElementById("filter-announcer");
    expect(region.getAttribute("role")).toBe("status");
    expect(region.textContent).toBe("");
  });

  it("has one h1 and a listing that is not a live region", () => {
    expect(doc.querySelectorAll("h1")).toHaveLength(1);
    expect(doc.getElementById("listing").hasAttribute("aria-live")).toBe(false);
  });
});

describe("headings and announcements", () => {
  const concert = (date, city) => ({ band: { slug: "a", name: "A" }, date, city, venue: "Sala", status: "scheduled", sources: ["https://example.com"] });
  const DATA = { artist: "A", updated_on: "2099-01-01", concerts: [concert("2099-01-15", "Bilbao"), concert("2099-02-16", "Madrid")] };
  const said = () => document.getElementById("filter-announcer")?.textContent;
  let box;

  beforeEach(async () => {
    await setLanguage("es");
    history.replaceState(null, "", "/");
    document.body.replaceChildren();
    box = document.body.appendChild(document.createElement("div"));
  });

  it("uses h2 for the featured concert and the months and h3 for the rows", async () => {
    await loadAndRender(box, () => Promise.resolve(DATA), { featured: true, linkBands: true });
    expect(box.querySelector("h2.featured-band")).not.toBeNull();
    expect(box.querySelectorAll("h2.month-heading").length).toBeGreaterThan(0);
    expect(box.querySelectorAll("li.concert h3").length).toBeGreaterThan(0);
    const levels = [...box.querySelectorAll("h1,h2,h3,h4")].map((h) => Number(h.tagName[1]));
    expect(levels[0]).toBe(2);
    levels.reduce((previous, level) => { expect(level - previous).toBeLessThanOrEqual(1); return level; }, 1);
  });

  it("announces the count after changing the city", async () => {
    await loadAndRender(box, () => Promise.resolve(DATA));
    box.querySelector('#filter-city [data-value="Bilbao"], #filter-city button:nth-of-type(2)').click();
    expect(said()).toContain("1 concierto");
  });

  it("announces the new range and its count after changing the dates", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2098-12-15T12:00:00Z") });
    try {
      await loadAndRender(box, () => Promise.resolve(DATA));
      expect(said()).toBe("");
      box.querySelector("#month-2099-02").click();
      expect(location.search).toContain("from=2099-02-01");
      expect(said()).toMatch(/feb.*: 1 concierto$/i);
    } finally {
      vi.useRealTimers();
    }
  });

  it("announces loading in a persistent status and clears it afterwards", async () => {
    let resolve;
    const loading = loadAndRender(box, () => new Promise((done) => { resolve = done; }));
    expect(said()).toBe(es.loading);
    expect(box.querySelector("[role=status]")).toBeNull();
    resolve(DATA);
    await loading;
    expect(said()).toBe("");
  });

  it("announces errors with an alert and stale data in the persistent status", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    await loadAndRender(box, () => Promise.reject(new Error("x")));
    expect(box.querySelector("[role=alert]").textContent).toContain(es.error);
    expect(said()).toBe("");
    const fetcher = vi.fn().mockResolvedValueOnce(DATA).mockRejectedValueOnce(new Error("503"));
    await loadAndRender(box, fetcher);
    await loadAndRender(box, fetcher);
    expect(said()).toBe(es.errorStale);
    quiet.mockRestore();
  });
});
