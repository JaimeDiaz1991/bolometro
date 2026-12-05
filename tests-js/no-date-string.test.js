// BOLO-99: no date parsing from strings (UTC/zone pitfalls).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const walk = (dir) =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return walk(p);
    return /\.(js|ts)$/.test(f) && !f.includes(".generated.") ? [p] : [];
  });

// new Date(`...`), new Date("..."), new Date(x.date...) with a string-like arg, Date.parse(...)
const FORBIDDEN = [/new Date\(\s*[`"']/, /Date\.parse\(/];

describe("date layer (BOLO-99)", () => {
  it("no new Date(string) nor Date.parse in web/ and worker/", () => {
    const offenders = [];
    for (const file of [...walk("web/src"), ...walk("worker")]) {
      readFileSync(file, "utf8").split("\n").forEach((line, i) => {
        if (FORBIDDEN.some((re) => re.test(line))) offenders.push(`${file}:${i + 1}`);
      });
    }
    expect(offenders).toEqual([]);
  });
});
