import { describe, expect, it } from "vitest";
import { sanitizeProfile } from "../worker/band-profile.js";

describe("sanitizeProfile", () => {
  it("returns stable defaults when there is no data", () => {
    expect(sanitizeProfile({})).toEqual({ website: null, social: {}, bio: null });
  });

  it("keeps valid https links and bio", () => {
    const band = { website: "https://itaca.example", social: { spotify: "https://open.spotify.com/artist/x", bandcamp: "https://itaca.bandcamp.com" },
      bio: { es: "Hola", en: "Hi" } };
    expect(sanitizeProfile(band)).toEqual({ website: "https://itaca.example", social: band.social, bio: band.bio });
  });

  it("filters non-https, foreign hosts, unknown keys and lookalike hosts", () => {
    const out = sanitizeProfile({ website: "http://x.example", social: {
      spotify: "https://example.org/x", instagram: "http://instagram.com/x", tiktok: "https://tiktok.com/x",
      youtube: "https://youtube.com.evil.org/x", facebook: "https://www.facebook.com/x" } });
    expect(out.website).toBeNull();
    expect(out.social).toEqual({ facebook: "https://www.facebook.com/x" });
  });

  it("drops bio texts that are too long, have < or > or are not text", () => {
    expect(sanitizeProfile({ bio: { es: "x".repeat(201), en: "ok" } }).bio).toEqual({ en: "ok" });
    expect(sanitizeProfile({ bio: { es: "a <b>", en: "" } }).bio).toBeNull();
    expect(sanitizeProfile({ bio: "texto" }).bio).toBeNull();
    expect(sanitizeProfile({ bio: { fr: "hola" } }).bio).toBeNull();
  });
});
