// @vitest-environment happy-dom
// Hostile URLs (BOLO-98)
import { describe, expect, it } from "vitest";
import { isSafeHttpsUrl, safeHttpsUrl } from "../web/src/shared/safe-url.js";
import { isHttps, sanitizeConcert } from "../worker/concerts.js";
import { sanitizeProfile } from "../worker/band-profile.js";
import { renderConcertCard, renderBandCard } from "../web/src/render.js";
import { toViewModel } from "../web/src/view.js";

const BAD = [
  "http://example.com", "javascript:alert(1)", "data:text/html,x", "//example.com", "https://", "https:///x",
  "https://user:pw@example.com/", "https://user@example.com/", "https://exa mple.com", "https://example.com/a b",
  "https://example.com/\nx", "https://example.com/\u0000", "https://example.com\\@evil.test", "https://" + "a".repeat(3000) + ".com",
  "", null, undefined, 5, {},
];

describe("safeHttpsUrl", () => {
  for (const u of BAD) it(`rejects ${JSON.stringify(u)?.slice(0, 40)}`, () => {
    expect(isSafeHttpsUrl(u)).toBe(false);
    expect(isHttps(u)).toBe(false);
    expect(safeHttpsUrl(u)).toBeNull();
  });
  it("accepts normal https URLs with query", () => {
    expect(safeHttpsUrl("https://www.example.com/a?b=1&c=2#x")).toBe("https://www.example.com/a?b=1&c=2#x");
  });
  it("hosts allowlist accepts subdomains only", () => {
    expect(safeHttpsUrl("https://www.ticketmaster.es/x", { hosts: ["ticketmaster.es"] })).not.toBeNull();
    expect(safeHttpsUrl("https://evilticketmaster.es/x", { hosts: ["ticketmaster.es"] })).toBeNull();
  });
});

describe("hostile data does not reach the output", () => {
  it("worker drops hostile ticket_url and profile links", () => {
    const c = sanitizeConcert({ date: "2099-01-01", city: "X", venue: "Y", ticket_url: "https://u:p@x.com/", source: "javascript:1" });
    expect(c.ticket_url).toBeNull();
    expect(c.source).toBeNull();
    const p = sanitizeProfile({ website: "https://u:p@x.com", social: {} });
    expect(p.website).toBeNull();
  });
  it("front: hostile band name is text and a javascript: ticket_url makes no link", () => {
    const data = { concerts: [{ date: "2099-01-01", city: "Madrid", venue: "Sala", ticket_url: "javascript:alert(1)", source: "https://u:p@x.com/", band: { slug: "x", name: "<img src=x onerror=alert(1)>" } }], sources: [] };
    const vm = toViewModel(data, "es", "2098-01-01");
    expect(vm.concerts[0].ticketUrl).toBeNull();
    const container = document.createElement("div");
    renderConcertCard(container, { ...vm.concerts[0], bandName: "<img src=x onerror=alert(1)>" });
    expect(container.querySelector("img")).toBeNull();
    expect([...container.querySelectorAll("a")].every((a) => !a.href.startsWith("javascript:") && !a.href.includes("u:p@"))).toBe(true);
  });
  it("front: band card ignores credentialed links", () => {
    const el = renderBandCard({ slug: "x", name: "X", styles: {}, website: "https://u:p@x.com", social: { spotify: "https://u:p@open.spotify.com/a" } }, []);
    expect(el.querySelectorAll("a[href*='@']")).toHaveLength(0);
  });
});
