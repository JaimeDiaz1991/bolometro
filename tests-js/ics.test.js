import { describe, expect, it } from "vitest";
import { buildIcs, googleCalendarUrl, icsFilename } from "../web/src/ics.js";

const NOW = new Date("2026-12-03T10:20:30Z");
const base = { date: "2027-02-05", time: "21:00", doors: "20:00", city: "Burgos", venue: "Sala Hangar",
  ticketUrl: "https://entradas.example/x" };
const ics = (c = {}, o = {}) => buildIcs({ ...base, ...c }, { artist: "Itaca Band", now: NOW, doorsLabel: "Doors", ...o });
const unfolded = (text) => text.replace(/\r\n /g, "");

describe("buildIcs", () => {
  it("builds a timed event in Europe/Madrid lasting 2 hours", () => {
    const text = ics();
    expect(text).toContain("DTSTART;TZID=Europe/Madrid:20270205T210000\r\n");
    expect(text).toContain("DTEND;TZID=Europe/Madrid:20270205T230000\r\n");
    expect(text).toContain("BEGIN:VTIMEZONE\r\nTZID:Europe/Madrid");
    expect(text).toContain("BYMONTH=3;BYDAY=-1SU");
    expect(text).toContain("BYMONTH=10;BYDAY=-1SU");
    expect(text).toContain("SUMMARY:Itaca Band - Burgos");
    expect(text).toContain("LOCATION:Sala Hangar\\, Burgos");
    expect(text).toContain("URL:https://entradas.example/x");
    expect(text).toContain("DESCRIPTION:Doors 20:00\\nhttps://entradas.example/x");
    expect(text).toContain("UID:2027-02-05-burgos-itaca-band@bolometro");
  });

  it("ends the next day when crossing midnight", () => {
    expect(ics({ time: "23:30" })).toContain("DTEND;TZID=Europe/Madrid:20270206T013000");
  });

  it.each([
    ["2027-02-28", "20270301"],
    ["2027-12-31", "20280101"],
    ["2028-02-28", "20280229"],
  ])("all-day event on %s ends (exclusive) on %s", (date, end) => {
    const text = ics({ date, time: null });
    expect(text).toContain(`DTSTART;VALUE=DATE:${date.replaceAll("-", "")}\r\n`);
    expect(text).toContain(`DTEND;VALUE=DATE:${end}\r\n`);
    expect(text).not.toContain("DTSTART;TZID");
  });

  it("keeps the local time across DST changes (no UTC conversion)", () => {
    expect(ics({ date: "2027-03-28", time: "21:00" })).toContain("DTSTART;TZID=Europe/Madrid:20270328T210000");
    expect(ics({ date: "2027-10-31", time: "21:00" })).toContain("DTSTART;TZID=Europe/Madrid:20271031T210000");
  });

  it("is well formed: CRLF, balanced blocks, UTC DTSTAMP, lines up to 75 octets", () => {
    const text = ics({ venue: "Teatro de la \u00d1 ".repeat(20), city: "Logro\u00f1o" });
    expect(text.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(text.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(text.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
    const lines = text.split("\r\n").slice(0, -1);
    for (const line of lines) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(lines.filter((l) => l.startsWith("BEGIN:")).map((l) => l.slice(6)).sort())
      .toEqual(lines.filter((l) => l.startsWith("END:")).map((l) => l.slice(4)).sort());
    expect(text).toContain("DTSTAMP:20261203T102030Z");
    expect(unfolded(text)).toContain("Teatro de la \u00d1");
  });

  it("escapes commas, semicolons, backslashes and line breaks", () => {
    const text = unfolded(ics({ venue: "A,B;C\\D\nE", city: "X" }));
    expect(text).toContain("LOCATION:A\\,B\\;C\\\\D\\nE\\, X");
  });

  it("omits URL without ticket and rejects invalid input", () => {
    expect(ics({ ticketUrl: null })).not.toContain("URL:");
    expect(() => ics({ date: "2027-02-30" })).toThrow();
    expect(() => ics({ date: "bad" })).toThrow();
    expect(() => ics({ time: "25:00" })).toThrow();
  });
});

describe("googleCalendarUrl", () => {
  it("builds a template link with local time and ctz", () => {
    const url = new URL(googleCalendarUrl(base, { artist: "Itaca Band", doorsLabel: "Doors" }));
    expect(url.origin + url.pathname).toBe("https://calendar.google.com/calendar/render");
    expect(url.searchParams.get("action")).toBe("TEMPLATE");
    expect(url.searchParams.get("text")).toBe("Itaca Band - Burgos");
    expect(url.searchParams.get("dates")).toBe("20270205T210000/20270205T230000");
    expect(url.searchParams.get("ctz")).toBe("Europe/Madrid");
    expect(url.searchParams.get("location")).toBe("Sala Hangar, Burgos");
    expect(url.searchParams.get("details")).toContain("https://entradas.example/x");
  });

  it("uses date-only values for all-day events and encodes parameters", () => {
    const url = googleCalendarUrl({ ...base, time: null, venue: "A&B=C" }, { artist: "X" });
    expect(new URL(url).searchParams.get("dates")).toBe("20270205/20270206");
    expect(new URL(url).searchParams.get("location")).toBe("A&B=C, Burgos");
    expect(url).toContain("A%26B%3DC");
  });
});

describe("icsFilename", () => {
  it("builds an ASCII slug", () => {
    expect(icsFilename({ ...base, city: "Logro\u00f1o" }, "Itaca Band")).toBe("itaca-band-logrono-2027-02-05.ics");
    expect(icsFilename(base, "Itaca Band")).toBe("itaca-band-burgos-2027-02-05.ics");
  });
});

describe("date range with unconfirmed day (BOLO-55)", () => {
  const range = { date: "2027-04-29", dateEnd: "2027-05-01", dateConfirmed: false, time: null, doors: null };
  it("exports an all-day range with exclusive end and a warning", () => {
    const text = unfolded(buildIcs({ ...base, ...range }, { artist: "Itaca Band", now: NOW, tbcLabel: "Day TBC" }));
    expect(text).toContain("DTSTART;VALUE=DATE:20270429");
    expect(text).toContain("DTEND;VALUE=DATE:20270502");
    expect(text).toContain("DESCRIPTION:Day TBC");
  });
  it("Google link uses the range", () => {
    const url = new URL(googleCalendarUrl({ ...base, ...range }, { artist: "Itaca Band", tbcLabel: "TBC" }));
    expect(url.searchParams.get("dates")).toBe("20270429/20270502");
    expect(url.searchParams.get("details")).toContain("TBC");
  });
  it("rejects an end before the start", () => {
    expect(() => googleCalendarUrl({ ...base, ...range, dateEnd: "2027-04-20" })).toThrow();
  });
});
