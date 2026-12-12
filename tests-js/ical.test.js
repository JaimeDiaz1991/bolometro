// worker/ical.js: feed iCalendar (BOLO-77). Pure and deterministic.
import { describe, expect, it } from "vitest";
import { buildFeed } from "../worker/ical.js";

const NOW = new Date("2026-12-05T10:00:00Z");
const ORIGIN = "https://bolometro.example";
const entry = (extra = {}, slug = "los-uno-vigo-sala-2027-03-01") => ({
  band: { slug: "los-uno", name: "Los Uno" },
  slug,
  concert: { date: "2027-03-01", time: "21:00", city: "Vigo", venue: "Sala", checked_on: "2026-12-01", ...extra },
});
const feed = (entries, name = "Los Uno") => buildFeed({ name, concerts: entries, now: NOW, origin: ORIGIN });
const unfold = (text) => text.replace(/\r\n /g, "");

describe("buildFeed", () => {
  it("estructura VCALENDAR con CRLF y cabeceras de refresco", () => {
    const out = feed([entry()]);
    expect(out.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(out.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(out).not.toMatch(/[^\r]\n/);
    expect(out).toContain("X-WR-CALNAME:Los Uno");
    expect(out).toContain("REFRESH-INTERVAL;VALUE=DURATION:PT12H");
    expect(out).toContain("X-PUBLISHED-TTL:PT12H");
    expect(out).toContain("BEGIN:VTIMEZONE");
    expect(out).toContain("DTSTART;TZID=Europe/Madrid:20270301T210000");
    expect(out).toContain("URL:https://bolometro.example/conciertos/los-uno-vigo-sala-2027-03-01");
    expect(out).toContain("DTSTAMP:20261201T000000Z");
  });
  it("UID estable aunque cambie la hora; SEQUENCE con history", () => {
    const a = feed([entry()]);
    const b = feed([entry({ time: "22:00", history: [{}, {}] })]);
    expect(a).toContain("UID:los-uno-vigo-sala-2027-03-01@bolometro");
    expect(b).toContain("UID:los-uno-vigo-sala-2027-03-01@bolometro");
    expect(a).toContain("SEQUENCE:0");
    expect(b).toContain("SEQUENCE:2");
  });
  it("cancelado se mantiene con STATUS:CANCELLED", () => {
    const out = feed([entry({ status: "cancelled" })]);
    expect(out).toContain("STATUS:CANCELLED");
    expect(out).toContain("BEGIN:VEVENT");
  });
  it("estados tentativos y confirmados", () => {
    expect(feed([entry({ status: "postponed" })])).toContain("STATUS:TENTATIVE");
    expect(feed([entry({ date_confirmed: false })])).toContain("STATUS:TENTATIVE");
    expect(feed([entry({ status: "confirmed" })])).toContain("STATUS:CONFIRMED");
  });
  it("no time: all-day", () => {
    const out = feed([entry({ time: null })]);
    expect(out).toContain("DTSTART;VALUE=DATE:20270301");
    expect(out).toContain("DTEND;VALUE=DATE:20270302");
    expect(out).not.toContain("TZID=Europe/Madrid:2027");
  });
  it("cambio de sala en LOCATION y DESCRIPTION", () => {
    const out = unfold(feed([entry({ status: "venue_changed", previous_venue: "Vieja" })]));
    expect(out).toContain("LOCATION:Sala\\, Vigo");
    expect(out).toContain("Vieja");
  });
  it("escapa ,;\\n y pliega a 75 octetos", () => {
    const out = feed([entry({ venue: "A;B,C", city: "Düsseldorf".repeat(8) })]);
    expect(unfold(out)).toContain("A\\;B\\,C");
    for (const line of out.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
  it("drops concerts older than 30 days and keeps recent ones", () => {
    const old = entry({ date: "2026-10-01" }, "old");
    const recent = entry({ date: "2026-11-20", status: "cancelled" }, "recent");
    const out = feed([old, recent]);
    expect(out).not.toContain("UID:old@");
    expect(out).toContain("UID:recent@bolometro");
  });
  it("is deterministic and an empty feed is valid", () => {
    expect(feed([entry()])).toBe(feed([entry()]));
    const empty = feed([]);
    expect(empty).toContain("BEGIN:VCALENDAR");
    expect(empty).not.toContain("BEGIN:VEVENT");
  });
});

describe("sale milestones in the feed (BOLO-149)", () => {
  const sale = { on_sale_at: "2026-12-20T10:00", limit_per_person: 4, presales: [{ starts_at: "2026-12-15T10:00", registration_ends_at: "2026-12-10T23:00" }] };
  it("one event per future milestone with stable UID and alarms", () => {
    const out = unfold(feed([entry({ sale })]));
    expect(out).toContain("UID:los-uno-vigo-sala-2027-03-01-inscripcion-1@bolometro");
    expect(out).toContain("UID:los-uno-vigo-sala-2027-03-01-preventa-1@bolometro");
    expect(out).toContain("UID:los-uno-vigo-sala-2027-03-01-venta@bolometro");
    expect(out).toContain("TRIGGER:-PT15M");
    expect(out).toContain("SUMMARY:Entradas: Los Uno\\, Vigo (venta general)");
    expect(out).toBe(unfold(feed([entry({ sale })])));
  });
  it("no past milestones", () => {
    const later = buildFeed({ name: "x", concerts: [entry({ sale })], now: new Date("2026-12-16T10:00:00Z"), origin: ORIGIN });
    expect(later).not.toContain("inscripcion-1");
    expect(later).not.toContain("preventa-1");
    expect(later).toContain("-venta@bolometro");
  });
  it("tickets-back event only with history", () => {
    expect(feed([entry()])).not.toContain("reabierta");
    const out = feed([entry({ history: [{ change: "status", from: "sold_out", to: null, on: "2026-12-04" }] })]);
    expect(out).toContain("-reabierta-2026-12-04@bolometro");
  });
});

describe("sales calendar (BOLO-186)", () => {
  const sale = { on_sale_at: "2026-12-20T10:00", limit_per_person: 4, presales: [{ name: "Fan", starts_at: "2026-12-15T10:00", registration_ends_at: "2026-12-10T23:00" }] };
  const salesFeed = (entries, now = NOW) => buildFeed({ name: "Ventas", concerts: entries, now, origin: ORIGIN, salesOnly: true });
  it("titles, two alarms and no concert event", () => {
    const out = unfold(salesFeed([entry({ sale })]));
    expect(out.match(/BEGIN:VEVENT/g)).toHaveLength(3);
    expect(out).not.toContain("SUMMARY:Los Uno - Vigo");
    expect(out).toContain("SUMMARY:Entradas: Los Uno\\, Vigo (preventa)");
    expect(out).toContain("SUMMARY:Entradas: Los Uno\\, Vigo (venta general)");
    expect(out.match(/BEGIN:VALARM/g)).toHaveLength(6);
    expect(out).toContain("TRIGGER:-PT15M");
    expect(out).toContain("DTSTART;TZID=Europe/Madrid:20261215T100000");
  });
  it("alarm at 20:00 of the day before in UTC (CET and CEST)", () => {
    expect(unfold(salesFeed([entry({ sale })]))).toContain("TRIGGER;VALUE=DATE-TIME:20261214T190000Z");
    const summer = { on_sale_at: "2027-06-10T10:00" };
    const out = unfold(salesFeed([entry({ sale: summer, date: "2027-08-01" })]));
    expect(out).toContain("TRIGGER;VALUE=DATE-TIME:20270609T180000Z");
  });
  it("stable UID, SEQUENCE from history and official URL only", () => {
    const withChannels = { ...sale, channels: [{ kind: "ticketer", name: "Ticketera", url: "https://tick.example/a", note: null }], presales: [{ ...sale.presales[0], url: "http://insecure.example" }] };
    const a = salesFeed([entry({ sale: withChannels, history: [{}] })]);
    expect(a).toBe(salesFeed([entry({ sale: withChannels, history: [{}] })]));
    const out = unfold(a);
    expect(out).toContain("UID:los-uno-vigo-sala-2027-03-01-preventa-1@bolometro");
    expect(out).toContain("SEQUENCE:1");
    expect(out).not.toContain("insecure.example");
    expect(out).toContain("URL:https://bolometro.example/conciertos/los-uno-vigo-sala-2027-03-01");
    expect(out).toContain("Ticketera (tick.example)");
    expect(out).toContain("Limit".length ? "4 por persona" : "");
    for (const line of a.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
  it("cancelled concert: phases with STATUS:CANCELLED", () => {
    const out = salesFeed([entry({ sale, status: "cancelled" })]);
    expect(out.match(/STATUS:CANCELLED/g).length).toBeGreaterThan(0);
    expect(out).not.toContain("STATUS:CONFIRMED");
  });
  it("no sale data: valid empty calendar", () => {
    const out = salesFeed([entry()]);
    expect(out).toContain("BEGIN:VCALENDAR");
    expect(out).not.toContain("BEGIN:VEVENT");
  });
});
