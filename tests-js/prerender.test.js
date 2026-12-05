// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { whenActivated } from "../web/src/prerender.js";

afterEach(() => { delete document.prerendering; });

describe("whenActivated", () => {
  it("ejecuta enseguida si no hay prerender", () => {
    document.prerendering = false;
    const fn = vi.fn();
    whenActivated(fn);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("espera a prerenderingchange y solo una vez", () => {
    document.prerendering = true;
    const fn = vi.fn();
    whenActivated(fn);
    expect(fn).not.toHaveBeenCalled();
    document.dispatchEvent(new Event("prerenderingchange"));
    document.dispatchEvent(new Event("prerenderingchange"));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("main.js difiere consentimiento, visita y sugerencia de idioma", () => {
    const src = readFileSync("web/src/main.js", "utf8");
    expect(src).toMatch(/whenActivated\(\(\) => \{[^}]*initConsent\([^}]*trackVisit\(\)/);
    expect(src).toContain("whenActivated(suggestLanguage)");
    expect(src).not.toMatch(/^initConsent\(|^trackVisit\(\)|^suggestLanguage\(/m);
  });
});
