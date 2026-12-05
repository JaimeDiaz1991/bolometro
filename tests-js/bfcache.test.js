import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { handle } from "../worker/index.js";

const files = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));

describe("bfcache", () => {
  it("ningun unload/beforeunload en el front", () => {
    for (const f of [...files("web/src").filter((f) => /\.(js|css)$/.test(f)), "web/index.html"]) {
      expect(readFileSync(f, "utf8"), f).not.toMatch(/\b(before)?unload\b|onunload/);
    }
  });

  it("las respuestas HTML no llevan no-store", async () => {
    const env = { ASSETS: { fetch: async () => new Response("<html><head><title>x</title></head><body></body></html>", { headers: { "content-type": "text/html" } }) } };
    for (const p of ["/", "/bands/x", "/conciertos/x", "/en/", "/favorites", "/accesibilidad"]) {
      const res = await handle(new Request(`https://e.test${p}`), env);
      expect(res.headers.get("cache-control") ?? "", p).not.toMatch(/no-store/);
    }
  });
});
