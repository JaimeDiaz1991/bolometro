import { describe, expect, it } from "vitest";
import { localizePath, stripLangPrefix } from "../web/src/shared/paths.ts";

describe("stripLangPrefix", () => {
  it.each([
    ["/", "es", "/"], ["/bands/x", "es", "/bands/x"], ["/en", "en", "/"], ["/en/", "en", "/"],
    ["/en/bands/x", "en", "/bands/x"], ["/english", "es", "/english"], ["/en/en", "en", "/en"],
  ])("%s", (input, lang, path) => expect(stripLangPrefix(input)).toEqual({ lang, path }));
});

describe("localizePath", () => {
  it("es keeps the path, en adds the prefix", () => {
    expect(localizePath("/bands/x", "es")).toBe("/bands/x");
    expect(localizePath("/bands/x", "en")).toBe("/en/bands/x");
    expect(localizePath("/", "en")).toBe("/en");
    expect(localizePath("/", "es")).toBe("/");
  });
});
