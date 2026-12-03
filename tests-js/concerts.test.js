// Pure Worker logic: filtering, ordering, time zone and URL sanitizing.
import { describe, expect, it } from "vitest";
import {
  cacheKey, concertsResponse, etagMatches, isHttps, secondsUntilMadridMidnight, sha256Hex, todayInMadrid, upcoming,
} from "../worker/concerts.js";

const TODAY = "2026-12-02";

function concert(date, { time = null, doors, city = "Barcelona", url = null, source = "https://example.org/agenda" } = {}) {
  return {
    date, time, city, venue: "Sala Apolo", ticket_url: url,
    source, checked_on: TODAY,
    ...(doors === undefined ? {} : { doors }),
  };
}

describe("upcoming", () => {
  it("excludes yesterday and includes today and tomorrow", () => {
    const yesterday = concert("2026-12-01");
    const today = concert("2026-12-02");
    const tomorrow = concert("2026-12-03");
    expect(upcoming([yesterday, today, tomorrow], TODAY)).toEqual([today, tomorrow]);
  });

  it("sorts ascending by date", () => {
    const a = concert("2027-03-01");
    const b = concert("2027-01-15");
    const c = concert("2027-02-10");
    expect(upcoming([a, b, c], TODAY)).toEqual([b, c, a]);
  });

  it("same date: by time, with no time last", () => {
    const noTime = concert("2027-01-15", { city: "Aaa" });
    const late = concert("2027-01-15", { time: "21:00" });
    const early = concert("2027-01-15", { time: "18:30" });
    expect(upcoming([noTime, late, early], TODAY)).toEqual([early, late, noTime]);
  });

  it("doors does not alter the order (same date and time, different doors)", () => {
    const a = concert("2027-01-15", { time: "21:00", city: "Bilbao", doors: "22:00" });
    const b = concert("2027-01-15", { time: "21:00", city: "Madrid", doors: "19:00" });
    expect(upcoming([b, a], TODAY)).toEqual([a, b]);
    expect(upcoming([a, b], TODAY)).toEqual([a, b]);
  });

  it("same date and time: by city", () => {
    const valencia = concert("2027-01-15", { time: "21:00", city: "Valencia" });
    const bilbao = concert("2027-01-15", { time: "21:00", city: "Bilbao" });
    const madrid = concert("2027-01-15", { time: "21:00", city: "Madrid" });
    expect(upcoming([valencia, bilbao, madrid], TODAY)).toEqual([bilbao, madrid, valencia]);
  });

  it("same date and time: sorts accented cities as in Spanish", () => {
    // With plain text comparison "\u00c1vila" would come last
    const bilbao = concert("2027-01-15", { time: "21:00", city: "Bilbao" });
    const avila = concert("2027-01-15", { time: "21:00", city: "\u00c1vila" });
    const zaragoza = concert("2027-01-15", { time: "21:00", city: "Zaragoza" });
    expect(upcoming([bilbao, avila, zaragoza], TODAY).map((c) => c.city)).toEqual(["\u00c1vila", "Bilbao", "Zaragoza"]);
  });

  it("empty list and all in the past", () => {
    expect(upcoming([], TODAY)).toEqual([]);
    expect(upcoming([concert("2025-05-01")], TODAY)).toEqual([]);
  });

  it("does not mutate the input list", () => {
    const list = [concert("2027-03-01"), concert("2027-01-15")];
    const copy = structuredClone(list);
    upcoming(list, TODAY);
    expect(list).toEqual(copy);
  });
});

describe("todayInMadrid", () => {
  it("in winter (UTC+1) it is already the next day at 23:30 UTC", () => {
    expect(todayInMadrid(new Date("2026-12-01T23:30:00Z"))).toBe("2026-12-02");
  });

  it("in summer (UTC+2) it is already the next day at 22:30 UTC", () => {
    expect(todayInMadrid(new Date("2027-07-01T22:30:00Z"))).toBe("2027-07-02");
  });

  it("at midday it matches the UTC date", () => {
    expect(todayInMadrid(new Date("2027-01-15T12:00:00Z"))).toBe("2027-01-15");
  });
});

describe("isHttps", () => {
  it("only accepts strings starting with https://", () => {
    expect(isHttps("https://a.org")).toBe(true);
    expect(isHttps("http://a.org")).toBe(false);
    expect(isHttps("javascript:alert(1)")).toBe(false);
    expect(isHttps("HTTPS://a.org")).toBe(false);
    expect(isHttps(null)).toBe(false);
    expect(isHttps(undefined)).toBe(false);
    expect(isHttps(3)).toBe(false);
  });
});

describe("concertsResponse", () => {
  const data = {
    artist: "Itaca Band",
    updated_on: "2026-12-02",
    sources: ["https://good.org/agenda", "http://insecure.org", "javascript:alert(1)"],
    concerts: [
      concert("2027-01-17", { url: "http://tickets.example/y" }),
      concert("2027-01-15", { time: "21:00", url: "https://tickets.example/x" }),
      concert("2027-01-18", { url: "javascript:alert(1)" }),
      concert("2026-11-30", { url: "https://tickets.example/past" }),
    ],
  };

  it("returns the agreed shape, filtered and sorted", () => {
    const r = concertsResponse(data, TODAY);
    expect(Object.keys(r).sort()).toEqual(["artist", "concerts", "sources", "today", "updated_on"]);
    expect(r.artist).toBe("Itaca Band");
    expect(r.updated_on).toBe("2026-12-02");
    expect(r.today).toBe(TODAY);
    expect(r.concerts.map((c) => c.date)).toEqual(["2027-01-15", "2027-01-17", "2027-01-18"]);
    for (const c of r.concerts) {
      expect(Object.keys(c).sort()).toEqual(["city", "date", "doors", "source", "ticket_url", "time", "venue"]);
    }
  });

  it("drops ticket and source URLs that are not https", () => {
    const r = concertsResponse(data, TODAY);
    expect(r.sources).toEqual(["https://good.org/agenda"]);
    expect(r.concerts.map((c) => c.ticket_url)).toEqual(["https://tickets.example/x", null, null]);
  });

  it("each concert source is sanitized: http, javascript: or missing become null", () => {
    const { source, ...noSource } = concert("2027-01-19");
    const r = concertsResponse({
      ...data,
      concerts: [
        concert("2027-01-15", { source: "https://good.org/x" }),
        concert("2027-01-16", { source: "http://insecure.org/x" }),
        concert("2027-01-17", { source: "javascript:alert(1)" }),
        noSource,
      ],
    }, TODAY);
    expect(r.concerts.map((c) => c.source)).toEqual(["https://good.org/x", null, null, null]);
  });

  it("a missing time is normalized to null", () => {
    const { time, ...noTime } = concert("2027-01-15");
    const r = concertsResponse({ ...data, concerts: [noTime] }, TODAY);
    expect(r.concerts[0].time).toBeNull();
  });

  it("doors is kept and, if missing, normalized to null", () => {
    const r = concertsResponse({ ...data, concerts: [
      concert("2027-01-15", { doors: "20:00" }), concert("2027-01-16")] }, TODAY);
    expect(r.concerts.map((c) => c.doors)).toEqual(["20:00", null]);
  });

  it("does not expose checked_on", () => {
    const r = concertsResponse(data, TODAY);
    expect(r.concerts[0]).not.toHaveProperty("checked_on");
  });

  it("does not mutate the input data", () => {
    const copy = structuredClone(data);
    concertsResponse(data, TODAY);
    expect(data).toEqual(copy);
  });

  it("tolerates missing sources", () => {
    const { sources, ...noSources } = data;
    expect(concertsResponse(noSources, TODAY).sources).toEqual([]);
  });
});

describe("sha256Hex", () => {
  it("is deterministic and returns 32 hex characters", async () => {
    const a = await sha256Hex("hello");
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(await sha256Hex("hello")).toBe(a);
    expect(await sha256Hex("bye")).not.toBe(a);
  });
});

describe("etagMatches", () => {
  const etag = '"abc"';
  it.each([
    ['"abc"', true],
    ['W/"abc"', true],
    ['"zzz", "abc"', true],
    ["*", true],
    ['"other"', false],
    ["", false],
    [null, false],
  ])("If-None-Match %s -> %s", (header, expected) => {
    expect(etagMatches(header, etag)).toBe(expected);
  });
  it("returns false when the etag is null/undefined", () => {
    expect(etagMatches('"a"', null)).toBe(false);
    expect(etagMatches("*", undefined)).toBe(false);
  });
});

describe("cacheKey", () => {
  it("changes with the date and with the data, and is a synthetic GET", async () => {
    const base = await cacheKey({ a: 1 }, "2026-12-02");
    expect(base.method).toBe("GET");
    expect(base.url).not.toBe((await cacheKey({ a: 1 }, "2026-12-03")).url);
    expect(base.url).not.toBe((await cacheKey({ a: 2 }, "2026-12-02")).url);
    expect(base.url).toBe((await cacheKey({ a: 1 }, "2026-12-02")).url);
  });
});

describe("secondsUntilMadridMidnight", () => {
  it("23:30 in Madrid -> 1800 s", () => {
    expect(secondsUntilMadridMidnight(new Date("2026-12-01T22:30:00Z"))).toBe(1800);
  });
  it("00:30 in Madrid -> 84600 s", () => {
    expect(secondsUntilMadridMidnight(new Date("2026-12-01T23:30:00Z"))).toBe(84600);
  });
  it("23 h day (March): 00:30 -> 81000 s", () => {
    expect(secondsUntilMadridMidnight(new Date("2026-03-28T23:30:00Z"))).toBe(81000);
  });
  it("25 h day (October): capped at 86400, and 23:30 -> 1800 s", () => {
    expect(secondsUntilMadridMidnight(new Date("2026-10-24T22:30:00Z"))).toBe(86400);
    expect(secondsUntilMadridMidnight(new Date("2026-10-25T22:30:00Z"))).toBe(1800);
  });
  it("right at midnight -> 86400; one second before -> 1", () => {
    expect(secondsUntilMadridMidnight(new Date("2026-12-01T23:00:00Z"))).toBe(86400);
    expect(secondsUntilMadridMidnight(new Date("2026-12-01T22:59:59Z"))).toBe(1);
  });
  it("never below 1 nor above 86400 over a whole year", () => {
    for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2027, 0, 1); t += 1800_000) {
      const s = secondsUntilMadridMidnight(new Date(t));
      expect(s).toBeGreaterThanOrEqual(1);
      expect(s).toBeLessThanOrEqual(86400);
    }
  });
});
