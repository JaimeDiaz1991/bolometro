// Code, comments and test names must be in English: Spanish only lives in locales/es.json, data/ and the HTML.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SPANISH_CHARS = /[áéíóúñ¿¡ÁÉÍÓÚÑ]/;
const CODE_EXTENSIONS = /\.(js|py|css|sh|jsonc?|ya?ml)$/;

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const files = ["src", "worker", "web/src", "web/sw", "tests", "tests-js", "scripts", ".github", "vite.config.js",
  "vitest.config.js", "wrangler.jsonc"]
  .flatMap((entry) => {
    const path = join(ROOT, entry);
    return statSync(path).isDirectory() ? walk(path) : [path];
  })
  .map((path) => relative(ROOT, path))
  .filter((path) => CODE_EXTENSIONS.test(path))
  .filter((path) => !path.startsWith("web/src/locales/"))
  // Allowed exceptions: this file (it defines the rule), the Spanish-named alias, the review workflow
  // (its prompt asks for Spanish output) and the tests that assert the Spanish catalog texts
  .filter((path) => ![
    "tests-js/english-code.test.js",
    "scripts/publicar.sh",
    ".github/workflows/revision-claude.yml",
    "tests-js/i18n.test.js",
    "tests-js/language-switcher.test.js",
  ].includes(path))
  .filter((path) => !path.includes("__pycache__"));

describe("English-only code", () => {
  it("finds files to check", () => {
    expect(files).toContain("worker/index.js");
    expect(files).toContain("web/src/i18n.js");
  });

  it.each(files)("%s has no Spanish characters", (path) => {
    const lines = readFileSync(join(ROOT, path), "utf-8").split("\n");
    const hits = lines.map((line, i) => [i + 1, line]).filter(([, line]) => SPANISH_CHARS.test(line));
    expect(hits.map(([n, line]) => `${n}: ${line.trim()}`)).toEqual([]);
  });
});
