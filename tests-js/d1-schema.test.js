// Sanity checks for the illustrative D1 schema (spike BOLO-37). It is never executed at runtime.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = readFileSync("worker/d1/schema.sql", "utf8");
const TABLES = ["styles", "bands", "band_styles", "band_sources", "concerts", "concert_confirmations"];
const INDEXES = [
  ["idx_concerts_date", "concerts(date)"],
  ["idx_concerts_band_date", "concerts(band_slug, date)"],
  ["idx_band_styles_style", "band_styles(style_slug)"],
];

describe("worker/d1/schema.sql", () => {
  it.each(TABLES)("creates table %s", (name) => {
    expect(sql).toMatch(new RegExp(`CREATE TABLE ${name} \\(`));
  });

  it.each(INDEXES)("creates index %s", (name, target) => {
    expect(sql).toContain(`CREATE INDEX ${name}`);
    expect(sql).toContain(target);
  });

  it("closes the parentheses of every CREATE TABLE", () => {
    const code = sql.replace(/--.*$/gm, "");
    const blocks = code.split("CREATE TABLE").slice(1);
    expect(blocks).toHaveLength(TABLES.length);
    for (const block of blocks) {
      const body = block.split(";")[0];
      expect(body.split("(").length).toBe(body.split(")").length);
    }
  });

  it("contains no DROP", () => expect(sql).not.toMatch(/\bDROP\b/i));
  it("is not bound in wrangler.jsonc", () => {
    expect(readFileSync("wrangler.jsonc", "utf8")).not.toMatch(/d1_databases/);
  });
});
