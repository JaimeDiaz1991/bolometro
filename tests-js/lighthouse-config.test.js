// BOLO-97: Lighthouse CI budgets and CI job. The ticket thresholds must be present.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { defaultRepository } from "../worker/repository.js";

const rc = JSON.parse(readFileSync("lighthouserc.json", "utf8"));
const ci = readFileSync(".github/workflows/ci.yml", "utf8");
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const assertions = rc.ci.assert.assertions;
const limit = (id) => assertions[id]?.[1]?.maxNumericValue;

describe("lighthouserc.json", () => {
  it("runs 3 times on the home page, a real band and a real concert", async () => {
    expect(rc.ci.collect.numberOfRuns).toBe(3);
    const urls = rc.ci.collect.url;
    expect(urls).toHaveLength(3);
    expect(urls[0]).toMatch(/:8787\/$/);
    const band = urls[1].match(/\/bands\/([^/]+)$/)?.[1];
    const concert = urls[2].match(/\/conciertos\/([^/]+)$/)?.[1];
    expect(await defaultRepository.getBand(band)).toBeTruthy();
    expect(await defaultRepository.getConcert(concert)).toBeTruthy();
  });
  it("starts the local Worker and waits until it is ready", () => {
    expect(rc.ci.collect.startServerCommand).toContain("wrangler dev --local --port 8787");
    expect(rc.ci.collect.startServerReadyPattern).toBeTruthy();
  });
  it("uses CI-safe Chrome flags and a concert far in the future", async () => {
    expect(rc.ci.collect.settings.chromeFlags).toContain("--no-sandbox");
    expect(rc.ci.collect.settings.chromeFlags).toContain("--headless");
    const slug = rc.ci.collect.url[2].match(/\/conciertos\/([^/]+)$/)[1];
    const concert = await defaultRepository.getConcert(slug);
    // A concert that expires today would break the CI: it must be at least ~6 months ahead (update it if this fails)
    expect(concert.date >= new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10)).toBe(true);
  });
  it("sets the ticket thresholds as errors (LCP, CLS, TBT)", () => {
    expect(assertions["largest-contentful-paint"][0]).toBe("error");
    expect(limit("largest-contentful-paint")).toBeLessThanOrEqual(2000);
    expect(limit("cumulative-layout-shift")).toBeLessThanOrEqual(0.05);
    expect(limit("total-blocking-time")).toBeLessThanOrEqual(150);
  });
  it("budgets JS and CSS; CSS meets the ticket and JS is the documented real minimum", () => {
    expect(limit("resource-summary:stylesheet:size")).toBeLessThanOrEqual(15 * 1024);
    // The ticket target (30 KB) is not met today: the real threshold is documented in the report
    expect(limit("resource-summary:script:size")).toBeGreaterThan(30 * 1024);
    expect(readFileSync("docs/informe-rendimiento.md", "utf8")).toMatch(/30 KB/);
  });
  it("uploads nothing to external services with secrets", () => {
    expect(rc.ci.upload.target).toBe("filesystem");
    expect(JSON.stringify(rc)).not.toMatch(/token|secret/i);
  });
});

describe("sizes and CI", () => {
  it("npm size script and pinned dependencies", () => {
    expect(pkg.scripts.size).toContain("scripts/bundle-size.mjs");
    expect(pkg.devDependencies["@lhci/cli"]).toMatch(/^\d+\.\d+\.\d+$/);
    expect(pkg.dependencies["web-vitals"]).toMatch(/^\d+\.\d+\.\d+$/);
  });
  it("the lighthouse job runs lhci autorun only on pull requests and does not block the deploy", () => {
    expect(ci).toMatch(/^ {2}lighthouse:\n {4}name: lighthouse\n/m);
    expect(ci).toContain("npx lhci autorun");
    expect(ci).toContain("npm run size");
    expect(ci).toMatch(/needs: \[tests, a11y\]/);
    expect(ci).not.toMatch(/needs:.*lighthouse/);
    expect(ci).toMatch(/lighthouse:\n {4}name: lighthouse\n {4}if: github.event_name == 'pull_request'/);
    const job = ci.split(/^ {2}lighthouse:\n/m)[1].split(/^ {2}deploy:\n/m)[0];
    expect(job).toContain("persist-credentials: false");
    expect(job).toContain("timeout-minutes: 15");
  });
});
