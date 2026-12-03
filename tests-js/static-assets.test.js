// Static assets in web/public: they exist, are valid and end up in dist/.
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "vite";
import { describe, expect, it } from "vitest";

const PUBLIC = "web/public";
const html = readFileSync("web/index.html", "utf-8");
const manifest = JSON.parse(readFileSync(join(PUBLIC, "manifest.webmanifest"), "utf-8"));

function pngSize(file) {
  const buf = readFileSync(file);
  expect(buf.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

/** Local paths ("/x.png") referenced by the head. */
function localRefs() {
  return [...html.matchAll(/(?:href|content)="(\/[^"#]+\.[a-z]+)"/g)].map((m) => m[1])
    .filter((p) => !p.startsWith("/src/"));
}

describe("static assets", () => {
  it("every local file referenced by index.html exists", () => {
    const refs = localRefs();
    expect(refs.length).toBeGreaterThan(3);
    for (const r of refs) expect(existsSync(join(PUBLIC, r)), r).toBe(true);
  });

  it("manifest is valid", () => {
    for (const k of ["name", "short_name", "start_url", "display", "lang"]) expect(manifest[k], k).toBeTruthy();
    expect(manifest.display).toBe("standalone");
    expect(manifest.theme_color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(manifest.background_color).toMatch(/^#[0-9a-f]{6}$/i);
    const sizes = manifest.icons.map((i) => i.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");
    expect(manifest.icons.some((i) => i.purpose === "maskable")).toBe(true);
    for (const i of manifest.icons) {
      expect(existsSync(join(PUBLIC, i.src)), i.src).toBe(true);
      const [w, h] = i.sizes.split("x").map(Number);
      expect(pngSize(join(PUBLIC, i.src))).toEqual([w, h]);
    }
  });

  it("PNG icons have the right size", () => {
    expect(pngSize(join(PUBLIC, "og-image.png"))).toEqual([1200, 630]);
    expect(pngSize(join(PUBLIC, "apple-touch-icon.png"))).toEqual([180, 180]);
    expect(pngSize(join(PUBLIC, "favicon-32.png"))).toEqual([32, 32]);
  });

  it("the build copies them to dist", async () => {
    const outDir = mkdtempSync(join(tmpdir(), "bolo-dist-"));
    await build({ logLevel: "silent", build: { outDir, emptyOutDir: true } });
    for (const f of ["manifest.webmanifest", "og-image.png", "favicon.svg", "logo.svg", "icon-512.png", "apple-touch-icon.png"]) {
      expect(existsSync(join(outDir, f)), f).toBe(true);
    }
  }, 60000);
});
