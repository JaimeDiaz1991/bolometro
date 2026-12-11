// BOLO-97: size measurement of dist/assets (raw and gzip) with a fake dist.
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkBudget, initialAssets, measureAssets } from "../scripts/bundle-size.mjs";

const dirs = [];
function fakeDist() {
  const dir = mkdtempSync(join(tmpdir(), "dist-"));
  dirs.push(dir);
  mkdirSync(join(dir, "assets"));
  writeFileSync(join(dir, "assets", "a.js"), "x".repeat(10000));
  writeFileSync(join(dir, "assets", "b.js"), "y".repeat(500));
  writeFileSync(join(dir, "assets", "s.css"), "body{}".repeat(100));
  writeFileSync(join(dir, "assets", "logo.png"), "png");
  return dir;
}
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

describe("measureAssets", () => {
  it("adds up JS and CSS raw and gzip and ignores other files", () => {
    const m = measureAssets(fakeDist());
    expect(m.js.raw).toBe(10500);
    expect(m.css.raw).toBe(600);
    expect(m.js.files).toBe(2);
    expect(m.js.gzip).toBeGreaterThan(0);
    expect(m.js.gzip).toBeLessThan(m.js.raw);
  });
  it("without dist it returns zeros", () => {
    expect(measureAssets(join(tmpdir(), "no-existe-bolo97")).js).toEqual({ raw: 0, gzip: 0, files: 0 });
  });
});

describe("initial load (BOLO-170)", () => {
  it("measures only what index.html loads up front, not the lazy chunks", () => {
    const dir = fakeDist();
    writeFileSync(join(dir, "index.html"), '<script type="module" src="/assets/a.js"></script><link rel="stylesheet" href="/assets/s.css">');
    const initial = initialAssets(dir);
    expect([...initial].sort()).toEqual(["a.js", "s.css"]);
    const m = measureAssets(dir, { only: initial });
    expect(m.js.raw).toBe(10000);
    expect(m.js.files).toBe(1);
    expect(m.css.files).toBe(1);
  });
  it("without index.html there is no initial set", () => expect(initialAssets(join(tmpdir(), "no-existe-bolo170"))).toBeNull());
});

describe("checkBudget", () => {
  const m = { js: { gzip: 1000 }, css: { gzip: 200 } };
  it("passes within the limits", () => expect(checkBudget(m, { maxJs: 1000, maxCss: 200 })).toEqual([]));
  it("lists every excess", () => {
    const errors = checkBudget(m, { maxJs: 999, maxCss: 199 });
    expect(errors).toHaveLength(2);
    expect(errors[0]).toMatch(/JS/);
  });
  it("does not fail without limits", () => expect(checkBudget(m, {})).toEqual([]));
});
