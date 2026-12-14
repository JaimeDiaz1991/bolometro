import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { afterAll, describe, expect, it } from "vitest";
import { buildProfile, generate, images, LIMITS } from "../scripts/rrss-perfil.mjs";
import { COLORS } from "../scripts/marca/bolazo.mjs";
import { SITE_ORIGIN } from "../web/src/site.js";

// The CI tests job has no Chromium: only the real drawing is skipped there.
const browser = await chromium.launch().catch(() => null);
afterAll(() => browser?.close());

const SIZES = {
  "foto-perfil.png": [1080, 1080],
  "destacada-agenda.png": [1080, 1920],
  "destacada-entradas.png": [1080, 1920],
  "destacada-rumores.png": [1080, 1920],
  "destacada-web.png": [1080, 1920],
};

describe("Instagram profile kit", () => {
  it("texts respect the limits and disclose the AI", () => {
    const profile = buildProfile();
    expect([...profile.name].length).toBeLessThanOrEqual(LIMITS.name);
    expect(profile.bio.length).toBeLessThanOrEqual(LIMITS.bio);
    expect(profile.bio).toContain("IA");
    expect(profile.category).toBe("Sitio web");
    expect(profile.name).toContain("Bol");
    expect(profile.link).toBe(`${SITE_ORIGIN}/?ref=instagram`);
    expect(buildProfile("https://example.org").link).toBe("https://example.org/?ref=instagram");
  });

  it("defines image sizes and uses only brand colors", () => {
    expect(Object.fromEntries(images().map((i) => [i.file, [i.width, i.height]]))).toEqual(SIZES);
    const used = images().flatMap((i) => i.svg.match(/(?:fill|stroke)="[^"]+"/g));
    const values = used.map((a) => a.split('"')[1]).filter((v) => v !== "none" && !v.startsWith("url("));
    for (const value of values) expect(Object.values(COLORS)).toContain(value);
  });

  it.skipIf(!browser)("generates PNGs with exact sizes and perfil.json", async () => {
    const dir = mkdtempSync(join(tmpdir(), "perfil-"));
    try {
      await generate(browser, dir);
      for (const [file, size] of Object.entries(SIZES)) {
        const png = readFileSync(join(dir, file));
        expect([png.readUInt32BE(16), png.readUInt32BE(20)], file).toEqual(size);
      }
      expect(JSON.parse(readFileSync(join(dir, "perfil.json"), "utf8"))).toEqual(buildProfile());
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);
});
