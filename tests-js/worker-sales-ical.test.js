// /ical/entradas.ics and sale phases in the other feeds (BOLO-186).
import { describe, expect, it, vi } from "vitest";
import { handle } from "../worker/index.js";
import { createRepository } from "../worker/repository.js";

const BASE = "https://bolometro.example";
const NOW = new Date("2026-12-02T10:00:00Z");
const sale = {
  on_sale_at: "2027-01-20T10:00",
  limit_per_person: 4,
  presales: [{ name: "Fans", starts_at: "2027-01-15T10:00", registration_url: "https://fans.example/alta", registration_ends_at: "2027-01-10T23:00", limit_per_person: 2 }],
  channels: [
    { kind: "ticketer", name: "Ticketera", url: "https://ticketera.example/evento" },
    { kind: "other", name: "Reventa", url: "http://reventa.example/x" },
    { kind: "box_office", name: "Taquilla", url: null },
  ],
  source: "https://s.org", checked_on: "2026-12-01",
};
const c = (date, city, extra = {}) => ({ date, time: "21:00", city, venue: "V", ticket_url: "https://t.org", source: "https://s.org", checked_on: "2026-12-01", ...extra });
const bands = [
  { slug: "zeta", name: "Zeta", styles: { primary: "jazz" }, sources: [], concerts: [c("2027-03-10", "Malaga", { sale })] },
  { slug: "alfa", name: "Alfa", styles: { primary: "jazz" }, sources: [], concerts: [c("2027-03-11", "Madrid", { sale: { ...sale, presales: [] } })] },
  { slug: "beta", name: "Beta", styles: { primary: "jazz" }, sources: [], concerts: [c("2027-03-12", "Sevilla")] },
];
const repo = (list = bands) => createRepository({ bands: list, styles: [{ slug: "jazz", parent: null }] });
const get = (path, init, repository = repo()) => handle(new Request(BASE + path, init), { ASSETS: { fetch: vi.fn() } }, { now: NOW, repository });
const unfold = (t) => t.replace(/\r\n /g, "");
const count = (t, re) => (t.match(re) ?? []).length;

describe("/ical/entradas.ics", () => {
  it("one event per phase with two alarms, Madrid time, official channels and limit", async () => {
    const res = await get("/ical/entradas.ics?g=zeta");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/calendar; charset=utf-8");
    const raw = await res.text();
    const text = unfold(raw);
    expect(count(text, /BEGIN:VEVENT/g)).toBe(3);
    expect(count(text, /BEGIN:VALARM/g)).toBe(6);
    expect(text).toContain("SUMMARY:Entradas: Zeta\\, Malaga (inscripci\u00f3n preventa)");
    expect(text).toContain("SUMMARY:Entradas: Zeta\\, Malaga (preventa Fans)");
    expect(text).toContain("SUMMARY:Entradas: Zeta\\, Malaga (venta general)");
    expect(text).toContain("DTSTART;TZID=Europe/Madrid:20270120T100000");
    // Day before at 20:00 Madrid (CET) and 15 minutes before
    expect(text).toContain("TRIGGER;VALUE=DATE-TIME:20270119T190000Z");
    expect(text).toContain("TRIGGER:-PT15M");
    expect(text).toContain("Ticketera: https://ticketera.example/evento");
    expect(text).not.toContain("reventa.example");
    expect(text).toContain("L\u00edmite: 4 por persona");
    expect(text).toContain("UID:zeta-");
    expect(text).toContain("X-WR-CALNAME:Bol\u00f3metro: entradas");
    expect(raw.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
    expect(raw.endsWith("\r\n")).toBe(true);
  });
  it("ETag and 304", async () => {
    const res = await get("/ical/entradas.ics");
    const again = await get("/ical/entradas.ics", { headers: { "if-none-match": res.headers.get("etag") } });
    expect(again.status).toBe(304);
  });
  it("?city= narrows, ?g= narrows, invalid g is 400", async () => {
    const all = await (await get("/ical/entradas.ics")).text();
    expect(count(all, /BEGIN:VEVENT/g)).toBe(4);
    const city = await (await get("/ical/entradas.ics?city=madrid")).text();
    expect(count(city, /BEGIN:VEVENT/g)).toBe(1);
    expect(count(await (await get("/ical/entradas.ics?g=alfa")).text(), /BEGIN:VEVENT/g)).toBe(1);
    expect((await get("/ical/entradas.ics?g=NO%20VALE!")).status).toBe(400);
  });
  it("without sale data it is a valid empty calendar", async () => {
    const res = await get("/ical/entradas.ics", undefined, repo([bands[2]]));
    const text = await res.text();
    expect(res.status).toBe(200);
    expect(text).toContain("BEGIN:VCALENDAR");
    expect(text).toContain("END:VCALENDAR");
    expect(text).not.toContain("BEGIN:VEVENT");
  });
  it("a date change keeps the UID; a change bumps SEQUENCE", async () => {
    const moved = (extra, on) => ({ ...bands[0], concerts: [c("2027-03-10", "Malaga", { sale: { ...sale, on_sale_at: on }, ...extra })] });
    const a = unfold(await (await get("/ical/entradas.ics?g=zeta", undefined, repo([moved({}, "2027-01-20T10:00")]))).text());
    const history = [{ on: "2026-12-01", change: "on_sale_at", from: "2027-01-20", to: "2027-01-22" }];
    const b = unfold(await (await get("/ical/entradas.ics?g=zeta", undefined, repo([moved({ history }, "2027-01-22T10:00")]))).text());
    const uid = (t) => t.match(/UID:zeta-[^\n\r]*venta@bolometro/)?.[0];
    expect(uid(a)).toBeTruthy();
    expect(uid(a)).toBe(uid(b));
    expect(b).toContain("DTSTART;TZID=Europe/Madrid:20270122T100000");
    expect(a).toContain("SEQUENCE:0");
    expect(b).toContain("SEQUENCE:1");
  });
  it("a cancelled concert keeps its phases as CANCELLED", async () => {
    const cancelled = { ...bands[0], concerts: [c("2027-03-10", "Malaga", { sale, status: "cancelled" })] };
    const text = await (await get("/ical/entradas.ics", undefined, repo([cancelled]))).text();
    expect(count(text, /STATUS:CANCELLED/g)).toBe(3);
  });
});

describe("sale phases in the other feeds", () => {
  it("band and favorites feeds carry the concert plus its phases", async () => {
    for (const path of ["/ical/bands/zeta.ics", "/ical/favorites.ics?g=zeta"]) {
      const text = await (await get(path)).text();
      expect(count(text, /BEGIN:VEVENT/g)).toBe(4);
      expect(text).toContain("Entradas: Zeta");
    }
  });
});
