// BOLO-233: static rules that keep the e2e independent of the system date and of data/.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
  d.isDirectory() ? (d.name === "data" ? [] : walk(join(dir, d.name))) : d.name.endsWith(".js") ? [join(dir, d.name)] : []);
const files = walk("e2e").map((path) => ({ path, text: readFileSync(path, "utf8") }));
const HELPER = join("e2e", "helpers", "test.js");
// The canary reads the browser clock on purpose
const CANARY = join("e2e", "determinism.spec.js");

describe("e2e determinism", () => {
  it("finds the specs", () => {
    expect(files.filter((f) => f.path.endsWith(".spec.js")).length).toBeGreaterThan(10);
  });

  it("no spec takes `test` from @playwright/test (only e2e/helpers/test.js, with the fixed clock)", () => {
    const offenders = files.filter((f) => f.path !== HELPER && /import\s*\{[^}]*\btest\b[^}]*\}\s*from\s*["']@playwright\/test["']/.test(f.text));
    expect(offenders.map((f) => f.path)).toEqual([]);
    for (const f of files.filter((f) => f.path.endsWith(".spec.js"))) expect(f.text, f.path).toMatch(/from "\.\/helpers\/test\.js"/);
  });

  it("page.clock.install only in the helper (use test.use({ now }) instead)", () => {
    expect(files.filter((f) => f.path !== HELPER && f.text.includes("clock.install")).map((f) => f.path)).toEqual([]);
  });

  it("no new Date() or Date.now() without arguments in specs and helpers", () => {
    const offenders = files.filter((f) => f.path !== CANARY && /new Date\(\s*\)|Date\.now\(\s*\)/.test(f.text));
    expect(offenders.map((f) => f.path)).toEqual([]);
  });

  it("no slugs chosen from the API at run time", () => {
    const offenders = files.filter((f) => /concerts\[0\]|styles\.find\(|bands\[0\]/.test(f.text));
    expect(offenders.map((f) => f.path)).toEqual([]);
  });

  it("playwright.config.js mounts the fixture data and E2E_NOW", () => {
    const config = readFileSync("playwright.config.js", "utf8");
    expect(config).toContain("--data e2e/fixtures/data");
    expect(config).toContain("--var E2E_NOW:");
    expect(config).toContain("globalTeardown");
  });

  it("E2E_NOW never reaches wrangler.jsonc or the workflows", () => {
    expect(readFileSync("wrangler.jsonc", "utf8")).not.toContain("E2E_NOW");
    for (const name of readdirSync(".github/workflows").filter((n) => /\.ya?ml$/.test(n))) {
      expect(readFileSync(join(".github/workflows", name), "utf8"), name).not.toContain("E2E_NOW");
    }
  });
});
