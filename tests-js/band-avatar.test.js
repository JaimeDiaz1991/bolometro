import { describe, expect, it } from "vitest";
import { avatarHue, initials } from "../web/src/band-avatar.js";

describe("initials", () => {
  it("takes up to two letters", () => {
    expect(initials("Los Uno")).toBe("LU");
    expect(initials("Itaca Band Extra")).toBe("IB");
    expect(initials("Mago")).toBe("M");
  });
  it("ignores accents, symbols and numbers", () => {
    expect(initials("\u00d1u")).toBe("N");
    expect(initials("\u00c1frica \u00d1and\u00fa")).toBe("AN");
    expect(initials("!!! 777")).toBe("?");
    expect(initials("The 1975")).toBe("T");
    expect(initials("")).toBe("?");
    expect(initials(undefined)).toBe("?");
  });
});

describe("avatarHue", () => {
  it("is deterministic and within 0..11", () => {
    expect(avatarHue("los-uno")).toBe(avatarHue("los-uno"));
    for (const s of ["a", "los-uno", "itaca-band", "", "zzzzzzzz"]) {
      const h = avatarHue(s);
      expect(Number.isInteger(h) && h >= 0 && h <= 11).toBe(true);
    }
  });
});
