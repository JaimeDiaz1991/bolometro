// The CSP audit of the built HTML (BOLO-98)
import { describe, expect, it } from "vitest";
import { auditAsset, auditHtml } from "../scripts/check-csp-dist.mjs";

describe("auditHtml", () => {
  it("accepts external scripts and ld+json blocks", () => {
    expect(auditHtml('<script type="module" src="/a.js"></script><script type="application/ld+json">{}</script>', "x")).toEqual([]);
  });
  for (const [name, html] of [
    ["inline script", "<script>alert(1)</script>"],
    ["style tag", "<style>a{}</style>"],
    ["style attr", '<p style="color:red">x</p>'],
    ["on attr", '<img src="a" onerror="x()">'],
    ["javascript:", '<a href="javascript:x()">x</a>'],
    ["base", '<base href="/">'],
  ]) it(`flags ${name}`, () => expect(auditHtml(html, "x")).not.toEqual([]));
});

describe("auditAsset", () => {
  it("flags eval and external urls", () => {
    expect(auditAsset("eval('x')", "a.js")).not.toEqual([]);
    expect(auditAsset("a{background:url(https://x.com/a.png)}", "a.css")).not.toEqual([]);
    expect(auditAsset("a{background:url(/a.png)}", "a.css")).toEqual([]);
  });
});
