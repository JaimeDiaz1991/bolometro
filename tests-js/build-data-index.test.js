// Data index generator: buildIndex on temp dirs and on the real data/.
import { describe, expect, it, afterEach } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildIndex } from "../scripts/build-data-index.mjs";
import { bands, styles } from "../worker/data-index.generated.js";

const dirs = [];
function fixture(files, stylesJson = { styles: [{ slug: "rock", name: { es: "Rock", en: "Rock" } }] }) {
  const dir = mkdtempSync(join(tmpdir(), "bolo-idx-"));
  dirs.push(dir);
  mkdirSync(join(dir, "bands"));
  writeFileSync(join(dir, "styles.json"), JSON.stringify(stylesJson));
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(dir, "bands", name), typeof content === "string" ? content : JSON.stringify(content));
  }
  return dir;
}
afterEach(() => { while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true }); });

describe("buildIndex", () => {
  it("reads bands in alphabetical order, and the styles", () => {
    const dir = fixture({ "b.json": { slug: "b", name: "B" }, "a.json": { slug: "a", name: "A" } });
    const idx = buildIndex(dir);
    expect(idx.bands.map((b) => b.slug)).toEqual(["a", "b"]);
    expect(idx.styles.map((s) => s.slug)).toEqual(["rock"]);
  });

  it("rejects a slug different from the file name", () => {
    const dir = fixture({ "a.json": { slug: "otro", name: "A" } });
    expect(() => buildIndex(dir)).toThrow(/slug/);
  });

  it("rejects invalid JSON", () => {
    const dir = fixture({ "a.json": "{no json" });
    expect(() => buildIndex(dir)).toThrow(/a\.json/);
  });

  it("rejects duplicate styles", () => {
    const s = { name: { es: "R", en: "R" } };
    const dir = fixture({}, { styles: [{ slug: "rock", ...s }, { slug: "rock", ...s }] });
    expect(() => buildIndex(dir)).toThrow(/duplicate/i);
  });
});

describe("real generated index", () => {
  it("contains every data/bands/*.json and the styles", () => {
    const slugs = readdirSync("data/bands").filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, "")).sort();
    expect(bands.map((b) => b.slug)).toEqual(slugs);
    expect(styles.length).toBeGreaterThan(0);
  });
});
