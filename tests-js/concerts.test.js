// Pure Worker logic: filtering, ordering, time zone and URL sanitizing.
import { describe, expect, it } from "vitest";
import { concertsResponse, filterConcerts, normalizeArea, isHttps, MAX_IDS, normalizeNotes, normalizePrice, normalizeStatus, normalizeTicketNote, parseIds, sanitizeConcert, STATUSES, todayInMadrid, upcoming } from "../worker/concerts.js";

const TODAY = "2026-12-02";

function concert(date, { time = null, doors, city = "Barcelona", url = null, source = "https://example.org/agenda" } = {}) {
  return {
    date, time, city, venue: "Sala Apolo", ticket_url: url,
    source, checked_on: TODAY,
    ...(doors === undefined ? {} : { doors }),
  };
}

describe("normalizeNotes", () => {
  it("keeps a clean string up to 200 characters", () => {
    expect(normalizeNotes("Fecha reprogramada")).toBe("Fecha reprogramada");
    expect(normalizeNotes("a".repeat(200))).toBe("a".repeat(200));
  });
  it.each([undefined, null, "", "   ", 5, ["x"], "a".repeat(201), "<b>x</b>", "a > b"])("%j => null", (v) => {
    expect(normalizeNotes(v)).toBeNull();
  });
  it("concertsResponse exposes notes (null when absent)", () => {
    const base = { time: null, city: "X", venue: "V", ticket_url: null, source: "https://s.org", checked_on: "2026-12-01" };
    const r = concertsResponse({ name: "A", concerts: [{ ...base, date: "2027-01-01", notes: "Aviso" }, { ...base, date: "2027-01-02" }] }, "2026-12-02");
    expect(r.concerts.map((c) => c.notes)).toEqual(["Aviso", null]);
  });
});

describe("ticket_note (BOLO-102)", () => {
  const base = { date: "2027-01-01", time: null, city: "X", venue: "V", source: "https://s.org", checked_on: "2026-12-01" };
  it.each(["not_on_sale_yet", "no_official_seller", "free", "door_only"])("keeps %s without ticket_url", (v) => {
    expect(sanitizeConcert({ ...base, ticket_url: null, ticket_note: v }).ticket_note).toBe(v);
  });
  it.each([undefined, null, "", "other", 5, ["free"], "FREE"])("%j => null", (v) => {
    expect(sanitizeConcert({ ...base, ticket_url: null, ticket_note: v }).ticket_note).toBeNull();
    expect(normalizeTicketNote(v)).toBeNull();
  });
  it("is null when the concert has a valid ticket_url", () => {
    expect(sanitizeConcert({ ...base, ticket_url: "https://t.example/e", ticket_note: "free" }).ticket_note).toBeNull();
  });
  it("is kept when ticket_url is hidden or not https", () => {
    expect(sanitizeConcert({ ...base, ticket_url: "http://t.example/e", ticket_note: "door_only" }).ticket_note).toBe("door_only");
  });
});

describe("area (BOLO-58)", () => {
  it("normalizeArea keeps clean text and nulls the rest", () => {
    expect(normalizeArea(" Barcelona ")).toBe("Barcelona");
    for (const v of [undefined, null, "", "  ", 5, "a".repeat(101), "<b>", "Bcn (x)"]) expect(normalizeArea(v)).toBeNull();
  });
  const list = [
    { date: "2027-01-01", city: "Barcelona" },
    { date: "2027-01-02", city: "L'Hospitalet de Llobregat (Barcelona)", area: "Barcelona" },
    { date: "2027-01-03", city: "Mislata (Valencia)", area: "Valencia" },
  ];
  it("filtering by city matches the effective area, ignoring case and accents", () => {
    expect(filterConcerts(list, { city: "barcelona" }).map((c) => c.date)).toEqual(["2027-01-01", "2027-01-02"]);
    expect(filterConcerts(list, { city: "Valencia" }).map((c) => c.date)).toEqual(["2027-01-03"]);
  });
  it("falls back to the exact municipality when no area matches", () => {
    expect(filterConcerts(list, { city: "Mislata (Valencia)" }).map((c) => c.date)).toEqual(["2027-01-03"]);
    expect(filterConcerts(list, { city: "Madrid" })).toEqual([]);
  });
  it("concertsResponse exposes area (null when absent)", () => {
    const r = concertsResponse({ name: "A", concerts: list.map((c) => ({ ...c, venue: "V", source: "https://s.org" })) }, "2026-12-02");
    expect(r.concerts.map((c) => c.area)).toEqual([null, "Barcelona", "Valencia"]);
  });
});

describe("normalizeStatus", () => {
  it("keeps valid values and turns anything else into null", () => {
    expect(normalizeStatus("free")).toBe("free");
    expect(normalizeStatus("SOLD_OUT")).toBeNull();
    expect(normalizeStatus(undefined)).toBeNull();
    expect(normalizeStatus(["free"])).toBeNull();
  });
});

const PRICE = {
  min: 18, max: 25, currency: "EUR", fees_included: false, door_min: 22,
  fees: null, source: "https://tickets.example/x", checked_on: "2026-12-03",
};

describe("normalizePrice fees (BOLO-82)", () => {
  it("keeps a numeric fees amount and rejects invalid ones", () => {
    expect(normalizePrice({ ...PRICE, fees: 3 }).fees).toBe(3);
    expect(normalizePrice({ ...PRICE, fees: 0 }).fees).toBe(0);
    for (const fees of [-1, "3", true, NaN]) expect(normalizePrice({ ...PRICE, fees })).toBeNull();
  });
});

describe("normalizePrice", () => {
  it("keeps a valid price with only the known keys", () => {
    expect(normalizePrice({ ...PRICE, extra: "x" })).toEqual(PRICE);
  });

  it("fills in the optional keys with null and EUR", () => {
    const minimal = { min: 10, source: "https://tickets.example/x", checked_on: "2026-12-03" };
    expect(normalizePrice(minimal)).toEqual({
      min: 10, max: null, currency: "EUR", fees_included: null, door_min: null, fees: null,
      source: "https://tickets.example/x", checked_on: "2026-12-03",
    });
  });

  it("accepts a single price (max equal to min) and zero", () => {
    expect(normalizePrice({ ...PRICE, min: 0, max: 0 }).max).toBe(0);
  });

  it("turns anything invalid into null", () => {
    const bad = [
      undefined, null, "18", 18, [18],
      { ...PRICE, min: "18" }, { ...PRICE, min: true }, { ...PRICE, min: -1 }, { ...PRICE, min: NaN },
      { ...PRICE, max: 10 }, { ...PRICE, max: "25" }, { ...PRICE, door_min: -2 },
      { ...PRICE, currency: "USD" }, { ...PRICE, fees_included: "yes" },
      { ...PRICE, source: "http://tickets.example/x" }, { ...PRICE, source: null },
      { ...PRICE, checked_on: "03/12/2026" }, { ...PRICE, min: undefined },
    ];
    for (const value of bad) expect(normalizePrice(value)).toBeNull();
  });
});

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
    name: "Itaca Band",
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
      expect(Object.keys(c).sort()).toEqual(["announcedOn", "area", "checked_on", "city", "date", "date_confirmed", "date_end", "doors", "festival", "history", "lat", "lon", "notes", "previous_venue", "price", "sale", "slug", "source", "status", "ticket_check", "ticket_note", "ticket_url", "time", "venue"]);
    }
  });

  it("drops ticket and source URLs that are not https", () => {
    const r = concertsResponse(data, TODAY);
    expect(r.sources).toEqual(["https://good.org/agenda"]);
    expect(r.concerts.map((c) => c.ticket_url)).toEqual(["https://tickets.example/x", null, null]);
    expect(r.concerts.every((c) => c.price === null)).toBe(true);
  });

  it("each concert source is sanitized: http, javascript: or missing become null", () => {
    const { source: _source, ...noSource } = concert("2027-01-19");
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
    const { time: _time, ...noTime } = concert("2027-01-15");
    const r = concertsResponse({ ...data, concerts: [noTime] }, TODAY);
    expect(r.concerts[0].time).toBeNull();
  });

  it("doors is kept and, if missing, normalized to null", () => {
    const r = concertsResponse({ ...data, concerts: [
      concert("2027-01-15", { doors: "20:00" }), concert("2027-01-16")] }, TODAY);
    expect(r.concerts.map((c) => c.doors)).toEqual(["20:00", null]);
  });

  it("exposes status for each valid value, null if missing and null for unknown values", () => {
    const withStatus = (status) => ({ ...concert("2027-01-15"), status });
    const r = concertsResponse({ ...data, concerts: [
      ...STATUSES.map(withStatus), concert("2027-01-15"), withStatus("agotado"), withStatus(5), withStatus("") ] }, TODAY);
    expect(STATUSES).toEqual(["confirmed", "sold_out", "cancelled", "postponed", "venue_changed", "free"]);
    expect(r.concerts.map((c) => c.status)).toEqual([...STATUSES, null, null, null, null]);
  });

  it("a cancelled concert keeps its ticket_url, date and order (the front decides what to show)", () => {
    const c = { ...concert("2027-01-15", { url: "https://t.example/x" }), status: "cancelled" };
    const r = concertsResponse({ ...data, concerts: [concert("2027-02-01"), c] }, TODAY);
    expect(r.concerts.map((x) => x.date)).toEqual(["2027-01-15", "2027-02-01"]);
    expect(r.concerts[0].ticket_url).toBe("https://t.example/x");
  });

  it("exposes checked_on, and null if missing", () => {
    const { checked_on: _checked_on, ...noChecked } = concert("2027-01-15");
    const r = concertsResponse({ ...data, concerts: [concert("2027-01-15"), noChecked] }, TODAY);
    expect(r.concerts.map((c) => c.checked_on)).toEqual([TODAY, null]);
  });

  it("does not mutate the input data", () => {
    const copy = structuredClone(data);
    concertsResponse(data, TODAY);
    expect(data).toEqual(copy);
  });

  it("tolerates missing sources", () => {
    const { sources: _sources, ...noSources } = data;
    expect(concertsResponse(noSources, TODAY).sources).toEqual([]);
  });
});

describe("price in concertsResponse", () => {
  it("is exposed sanitized, and null when missing or garbage", () => {
    const data = { concerts: [
      { ...concert("2026-12-10"), price: { ...PRICE, extra: 1 } },
      concert("2026-12-11"),
      { ...concert("2026-12-12"), price: { ...PRICE, source: "http://x.org" } },
      { ...concert("2026-12-13"), price: "gratis" },
    ] };
    expect(concertsResponse(data, TODAY).concerts.map((c) => c.price)).toEqual([PRICE, null, null, null]);
  });
});

describe("parseIds", () => {
  it("absent or empty", () => {
    expect(parseIds(null)).toEqual({ ids: null });
    expect(parseIds("")).toEqual({ ids: [] });
    expect(parseIds("  ")).toEqual({ ids: [] });
  });
  it("trims, lowercases, dedupes keeping order", () => {
    expect(parseIds(" Talco, ginebras ,talco,").ids).toEqual(["talco", "ginebras"]);
  });
  it("rejects invalid formats", () => {
    for (const raw of ["a b", "../x", "a,,b", "-a", "a_b", "x".repeat(65)]) expect(parseIds(raw).error).toBeTruthy();
  });
  it("limits to MAX_IDS unique ids", () => {
    const list = (n) => Array.from({ length: n }, (_, i) => `b${i}`).join(",");
    expect(MAX_IDS).toBe(100);
    expect(parseIds(list(100)).ids).toHaveLength(100);
    expect(parseIds(list(101)).error).toBeTruthy();
  });
});

describe("BOLO-75: statuses, previous_venue and history", () => {
  const base = { date: "2027-01-01", city: "X", venue: "Sala Nueva", ticket_url: null, source: "https://s.org", checked_on: "2026-12-01" };

  it("STATUSES matches STATUSES in src/concerts.py (parity)", async () => {
    const { readFileSync } = await import("node:fs");
    const py = readFileSync("src/concerts.py", "utf8");
    const list = py.match(/^STATUSES = \(([^)]*)\)/m)[1].match(/"([a-z_]+)"/g).map((s) => s.slice(1, -1));
    expect(STATUSES).toEqual(list);
    expect(STATUSES).toContain("venue_changed");
  });

  it("previous_venue only with venue_changed and valid", () => {
    const ok = sanitizeConcert({ ...base, status: "venue_changed", previous_venue: "Sala Vieja" });
    expect(ok.previous_venue).toBe("Sala Vieja");
    expect(sanitizeConcert({ ...base, status: "sold_out", previous_venue: "Sala Vieja" }).previous_venue).toBeNull();
    expect(sanitizeConcert({ ...base, previous_venue: "Sala Vieja" }).previous_venue).toBeNull();
    for (const v of ["", "<b>", "Sala (x)", "Sala Nueva", "a".repeat(101), 3]) {
      expect(sanitizeConcert({ ...base, status: "venue_changed", previous_venue: v }).previous_venue).toBeNull();
    }
    expect(sanitizeConcert(base).previous_venue).toBeNull();
  });

  it("history: array ([] if none), cleaned and capped at 10", () => {
    const entry = { on: "2026-12-01", change: "status", from: null, to: "sold_out" };
    expect(sanitizeConcert(base).history).toEqual([]);
    expect(sanitizeConcert({ ...base, history: "x" }).history).toEqual([]);
    expect(sanitizeConcert({ ...base, history: [entry, { ...entry, change: "price" }, { ...entry, to: "<b>" }, { ...entry, on: "ayer" }, 3] }).history).toEqual([entry]);
    expect(sanitizeConcert({ ...base, history: Array(12).fill(entry) }).history).toHaveLength(10);
    expect(sanitizeConcert({ ...base, history: [{ on: "2026-12-01", change: "date", from: "2027-01-01", to: "2027-01-02", extra: 1 }] }).history)
      .toEqual([{ on: "2026-12-01", change: "date", from: "2027-01-01", to: "2027-01-02" }]);
  });
});
