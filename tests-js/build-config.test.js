// buildDefines: version and build date injected into the front at build time.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resolveConfig } from "vite";
import { describe, expect, it } from "vitest";
import { buildDefines, notFoundPage } from "../vite.config.js";

function versionFile(content) {
  const file = join(mkdtempSync(join(tmpdir(), "bolo-")), "VERSION");
  writeFileSync(file, content);
  return file;
}

describe("buildDefines", () => {
  it("reads VERSION (trimming the trailing newline) and JSON-encodes both values", () => {
    const d = buildDefines({ versionFile: versionFile("1.2.3\n"), env: {}, now: new Date("2026-12-03T10:00:00Z") });
    expect(d).toEqual({ __APP_VERSION__: '"1.2.3"', __BUILD_DATE__: '"2026-12-03"' });
  });

  it("uses the Europe/Madrid date, not the UTC one", () => {
    const d = buildDefines({ versionFile: versionFile("1.0.0"), env: {}, now: new Date("2026-12-03T23:30:00Z") });
    expect(d.__BUILD_DATE__).toBe('"2026-12-04"');
  });

  it("lets BUILD_DATE override the date", () => {
    const d = buildDefines({ versionFile: versionFile("1.0.0"), env: { BUILD_DATE: "2030-01-31" }, now: new Date() });
    expect(d.__BUILD_DATE__).toBe('"2030-01-31"');
  });

  it("rejects a malformed version", () => {
    expect(() => buildDefines({ versionFile: versionFile("v1.2"), env: {}, now: new Date() })).toThrow(/VERSION/);
  });

  it("rejects an invalid BUILD_DATE", () => {
    for (const bad of ["2026-13-01", "2026-02-30", "hoy", "2026-1-1"]) {
      expect(() => buildDefines({ versionFile: versionFile("1.0.0"), env: { BUILD_DATE: bad }, now: new Date() }))
        .toThrow(/BUILD_DATE/);
    }
  });
});

describe("vite.config.js", () => {
  it("passes the build constants to define", async () => {
    const old = process.env.BUILD_DATE;
    process.env.BUILD_DATE = "2031-02-03";
    try {
      const config = await resolveConfig({ configFile: join(process.cwd(), "vite.config.js") }, "build");
      expect(config.define.__BUILD_DATE__).toBe('"2031-02-03"');
      expect(config.define.__APP_VERSION__).toMatch(/^"\d+\.\d+\.\d+"$/);
    } finally {
      if (old === undefined) delete process.env.BUILD_DATE; else process.env.BUILD_DATE = old;
    }
  });
});

describe("notFoundPage (BOLO-56)", () => {
  it("emits 404.html from index.html with noindex", () => {
    const emitted = [];
    const plugin = notFoundPage();
    plugin.generateBundle.call(
      { emitFile: (f) => emitted.push(f) },
      {},
      { "index.html": { type: "asset", source: "<html><head></head><body></body></html>" } },
    );
    expect(emitted).toHaveLength(1);
    expect(emitted[0].fileName).toBe("404.html");
    expect(emitted[0].source).toContain('<meta name="robots" content="noindex">');
  });
});

describe("wrangler.jsonc (BOLO-56)", () => {
  it("serves dist/404.html with 404 on unknown routes", () => {
    const text = readFileSync("wrangler.jsonc", "utf-8");
    expect(text).toMatch(/"not_found_handling":\s*"404-page"/);
  });
});
