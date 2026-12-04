// BOLO-96: the a11y e2e job gates the deploy and the e2e specs stay out of vitest.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const ci = readFileSync(".github/workflows/ci.yml", "utf8");
const pkg = JSON.parse(readFileSync("package.json", "utf8"));

describe("a11y in CI", () => {
  it("has an a11y job that runs the e2e and deploy waits for it", () => {
    expect(ci).toMatch(/^ {2}a11y:\n {4}name: a11y\n/m);
    expect(ci).toContain("run: npm run test:e2e");
    expect(ci).toMatch(/needs: \[tests, a11y\]/);
  });

  it("every action is pinned by SHA", () => {
    for (const line of ci.split("\n").filter((l) => l.includes("uses:"))) expect(line).toMatch(/@[0-9a-f]{40} # v/);
  });

  it("pins the Playwright dependencies to exact versions and keeps e2e out of vitest", () => {
    for (const name of ["@playwright/test", "@axe-core/playwright"]) expect(pkg.devDependencies[name]).toMatch(/^\d+\.\d+\.\d+$/);
    expect(pkg.scripts["test:e2e"]).toBe("playwright test");
    expect(readFileSync("vitest.config.js", "utf8")).toContain('include: ["tests-js/**/*.test.js"]');
  });
});
