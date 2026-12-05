// Guard (BOLO-98): no inline code nor APIs that inject HTML/code in web/src and worker
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const files = (dir) =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === "d1" || f === "locales" ? [] : files(p);
    return /\.(js|ts)$/.test(f) && !f.includes(".generated.") ? [p] : [];
  });

const FORBIDDEN = [/\binnerHTML\b/, /\bouterHTML\b/, /insertAdjacentHTML/, /document\.write/, /javascript:/, /\beval\(/, /new Function\(/, /setAttribute\(\s*["']style["']/, /setAttribute\(\s*["']on/];

describe("no unsafe DOM APIs", () => {
  const all = [...files("web/src"), ...files("worker")];
  it("has files to check", () => expect(all.length).toBeGreaterThan(10));
  for (const re of FORBIDDEN) {
    it(String(re), () => {
      const hits = all.filter((f) => re.test(readFileSync(f, "utf8").replace(/\/\/.*$/gm, "")));
      expect(hits).toEqual([]);
    });
  }
  it("ld+json only in worker/jsonld.js", () => {
    const hits = all.filter((f) => readFileSync(f, "utf8").includes("ld+json")).sort();
    expect(hits).toEqual(["worker/jsonld.js"]);
  });
});
