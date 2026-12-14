// @vitest-environment node
// Launch carousel (BOLO-206). The composition tests need Playwright's Chromium.
import { existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { describe, expect, it } from "vitest";
import { carouselData, generate, palette, prompts } from "../scripts/rrss-lanzamiento.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const jpegSize = (file) => {
  const bytes = readFileSync(file);
  const at = bytes.indexOf(Buffer.from([0xff, 0xc0]));
  return [bytes.readUInt16BE(at + 7), bytes.readUInt16BE(at + 5)];
};
const longest = (values) => values.reduce((a, b) => (b.length > a.length ? b : a), "");

describe("launch carousel sources", () => {
  it("has six prompts colored from the tokens, asking for no text", () => {
    expect(prompts()).toHaveLength(6);
    for (const { prompt } of prompts()) {
      expect(prompt).toContain("No text, no letters, no logos, no recognizable people");
      expect(prompt).not.toMatch(/\{\w+\}/);
    }
    expect(read("rrss/lanzamiento/prompts.json")).not.toMatch(/#[0-9a-f]{6}|oklch\(/i);
    expect(Object.values(palette()).every(Boolean)).toBe(true);
  });

  it("has no literal colors in the templates", () => {
    expect(read("rrss/lanzamiento/plantillas.mjs")).not.toMatch(/(?<!&)#[0-9a-f]{3,8}\b|oklch\(|rgba?\(|hsl\(/i);
  });

  it("has a caption with the AI notice, at most 5 hashtags and 6 alt texts", () => {
    const caption = read("rrss/lanzamiento/pie.txt");
    expect(caption).toMatch(/\bIA\b/);
    expect(caption.match(/#\p{L}+/gu).length).toBeLessThanOrEqual(5);
    expect(caption.match(/^\d\. /gm)).toHaveLength(6);
  });
});

describe.skipIf(!existsSync(chromium.executablePath()))("launch carousel composition", () => {
  it("fits the longest city and band names in six 1080x1350 JPEGs, and rejects overflow", async () => {
    const concerts = readdirSync(new URL("../data/bands", import.meta.url)).map((f) => JSON.parse(read(`data/bands/${f}`)));
    const city = longest(concerts.flatMap((b) => b.concerts.map((c) => c.area ?? c.city)));
    const band = longest(concerts.map((b) => b.name));
    const real = carouselData("2000-01-01");
    const data = { ...real, cities: real.cities.map(() => city), bands: real.bands.map(() => band) };
    const outDir = mkdtempSync(join(tmpdir(), "carousel-"));
    const browser = await chromium.launch();
    try {
      const files = await generate(browser, { outDir, data, backgrounds: outDir });
      expect(files).toHaveLength(6);
      for (const file of files) expect(jpegSize(file)).toEqual([1080, 1350]);
      const tooMany = { ...data, cities: Array(20).fill(city) };
      await expect(generate(browser, { outDir, data: tooMany, backgrounds: outDir })).rejects.toThrow("does not fit");
    } finally {
      await browser.close();
    }
  }, 60_000);
});
