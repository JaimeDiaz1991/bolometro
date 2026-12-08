// @vitest-environment happy-dom
// Internal /design page (BOLO-92): token samples, route, noindex and left out of the sitemap.
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { setLanguage } from "../web/src/i18n.js";
import { paintDesign } from "../web/src/design-view.js";
import { parseRoute } from "../web/src/router.js";
import { loadTokens } from "../scripts/build-tokens.mjs";
import { handle } from "../worker/index.js";
import { buildRobots, buildSitemap, pageMeta } from "../worker/seo.js";
import { createRepository } from "../worker/repository.js";

const es = JSON.parse(readFileSync("web/src/locales/es.json", "utf-8"));
const en = JSON.parse(readFileSync("web/src/locales/en.json", "utf-8"));
let container;

beforeEach(() => {
  setLanguage("es", { storage: null });
  document.body.innerHTML = "<div id='c'></div>";
  container = document.getElementById("c");
});

describe("design view", () => {
  it("paints a sample per color, space, radius and shadow plus fonts, without h1 or inline html", () => {
    paintDesign(container);
    const tokens = loadTokens();
    expect(container.querySelector("h1")).toBeNull();
    expect(container.querySelectorAll("[data-token]").length).toBe(tokens.length);
    for (const t of tokens.filter((x) => x.type === "color" && !x.light.startsWith("{"))) {
      expect(container.querySelector(`[data-token="${t.name}"]`)?.textContent, t.name).toContain(t.light);
    }
    expect([...container.querySelectorAll("h2")].map((h) => h.textContent)).toEqual([es.designColors, es.designStyleTints, es.designSpacing, es.designRadii, es.designSteps, es.designUtilities, es.designShadows, es.designTypography, es.designBehaviour]);
  });

  it("has the texts in both languages", () => {
    for (const key of ["designTitle", "designHeading", "designDescription", "designColors", "designSpacing", "designRadii", "designShadows", "designTypography"]) {
      expect(es[key], key).toBeTruthy();
      expect(en[key], key).toBeTruthy();
    }
  });
});

describe("/design route and SEO", () => {
  const index = readFileSync("web/index.html", "utf8");
  const repository = createRepository({ styles: [], bands: [] });
  const get = (path) => handle(new Request("https://b.example" + path), { ASSETS: { fetch: async () => new Response(index, { headers: { "content-type": "text/html" } }) } }, { now: new Date("2026-12-02T10:00:00Z"), repository });

  it("router knows /design and /en/design", () => {
    expect(parseRoute("/design")).toEqual({ name: "design" });
    expect(parseRoute("/en/design/")).toEqual({ name: "design" });
  });

  it("Worker serves /design with noindex; not in the sitemap; Disallow in robots", async () => {
    const res = await get("/design");
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('name="robots" content="noindex"');
    expect(html).toMatch(/<link rel="canonical" href="[^"]*\/design"/);
    expect(pageMeta({ route: "design", lang: "es" }).noindex).toBe(true);
    expect(pageMeta({ route: "design", lang: "en" }).title).toContain(en.designTitle.replace("Bol\u00f3metro \u00b7 ", ""));
    expect(buildSitemap({ bands: [], styles: [] })).not.toContain("/design");
    expect(buildRobots()).toContain("Disallow: /design");
  });
});
