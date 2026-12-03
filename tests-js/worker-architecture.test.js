// The Worker must not know any concrete band nor import data/ directly.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("worker/index.js", () => {
  const src = readFileSync("worker/index.js", "utf8");
  it("mentions no band", () => expect(src).not.toMatch(/itaca/i));
  it("does not import from ../data/", () => expect(src).not.toMatch(/\.\.\/data\//));
});
