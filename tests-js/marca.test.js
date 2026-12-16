// Bolazo (BOLO-209): single source for the mascot and its committed files.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as brand from "../scripts/marca/bolazo.mjs";

const all = [
  brand.logoSvg(),
  brand.faviconSvg(),
  brand.profileSvg(),
  brand.ogSvg(),
  ...Object.keys(brand.SCENES).map((name) => brand.sceneSvg(name)),
];
const html = readFileSync("web/index.html", "utf8");

describe("brand", () => {
  it("preserves the original Bolazo portrait from BOLO-220", () => {
    const portrait = readFileSync("marca/bolazo.jpg");
    expect(createHash("sha256").update(portrait).digest("hex")).toBe(
      "42076a4cf81953834fceea653f1ced1f4e0b81f18ba6c7b6ee5c40b77aa1f3ff",
    );
  });

  it("committed SVGs match the module (run npm run marca:iconos)", () => {
    expect(readFileSync("web/public/logo.svg", "utf8")).toBe(brand.logoSvg());
    expect(readFileSync("web/public/favicon.svg", "utf8")).toBe(brand.faviconSvg());
  });

  it("uses only the colors of tokens/brand.json", () => {
    const allowed = Object.values(brand.COLORS);
    for (const svg of all) {
      for (const hex of svg.match(/#[0-9a-f]{6}\b/gi) ?? []) expect(allowed).toContain(hex);
    }
  });

  it("has no scripts or external references", () => {
    for (const svg of all) {
      expect(svg).not.toMatch(/<script|\son\w+=|href="(?!#)|url\((?!#)/i);
    }
  });

  it("draws every scene and rejects unknown ones", () => {
    for (const name of Object.keys(brand.SCENES)) expect(brand.sceneSvg(name)).toContain("<svg ");
    expect(() => brand.sceneSvg("nope")).toThrow();
  });

  it("the header shows a decorative mascot and keeps the h1 text", () => {
    const h1 = html.match(/<h1 class="wordmark-h1">.*?<\/h1>/s)[0];
    expect(h1).toMatch(/<img[^>]*src="\/logo\.svg" alt=""/);
    expect(h1).toContain("Bol\u00f3metro \u2014 ");
  });
});

describe("usos del logo", () => {
  it("el carrusel de lanzamiento ajusta el SVG a su caja", async () => {
    const css = readFileSync("rrss/lanzamiento/plantillas.mjs", "utf8");
    expect(css).toContain(".logo svg{display:block;width:100%;height:100%}");
  });
});
