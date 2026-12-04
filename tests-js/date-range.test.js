import { describe, expect, it } from "vitest";
import { normalizeDateRange, sanitizeConcert } from "../worker/concerts.js";
import { buildMusicEvent } from "../worker/jsonld.js";
import { toViewModel } from "../web/src/view.js";
import { formatDateRange } from "../web/src/format.js";
import "../web/src/i18n.js";

const base = { date: "2027-04-29", city: "Villarrobledo", venue: "Festival Vi\u00f1a Rock", source: "https://s.org", checked_on: "2026-12-03" };

describe("normalizeDateRange", () => {
  it("keeps a valid range and the unconfirmed flag", () => {
    expect(normalizeDateRange({ ...base, date_end: "2027-05-01", date_confirmed: false })).toEqual({ date_end: "2027-05-01", date_confirmed: false });
    expect(normalizeDateRange({ ...base, date_end: "2027-05-01" })).toEqual({ date_end: "2027-05-01", date_confirmed: true });
  });
  it.each([undefined, null, "x", "2027-04-29", "2027-04-01", "2027-02-30", 5])("invalid date_end %j => no range", (end) => {
    expect(normalizeDateRange({ ...base, date_end: end, date_confirmed: false })).toEqual({ date_end: null, date_confirmed: true });
  });
  it("is exposed by sanitizeConcert and the JSON-LD gets endDate", () => {
    const c = sanitizeConcert({ ...base, date_end: "2027-05-01", date_confirmed: false });
    expect(c.date_end).toBe("2027-05-01");
    const e = buildMusicEvent({ ...c, slug: "s", band: { slug: "b", name: "B" } }, { origin: "https://x.example", today: "2026-12-04" });
    expect(e.startDate).toBe("2027-04-29");
    expect(e.endDate).toBe("2027-05-01");
  });
});

describe("view model", () => {
  const vm = (extra) => toViewModel({ artist: "A", concerts: [{ ...base, ...extra }] }, "es", "2026-12-04").concerts[0];
  it("shows the range and the TBC note", () => {
    const c = vm({ date_end: "2027-05-01", date_confirmed: false });
    expect(c.dateConfirmed).toBe(false);
    expect(c.timeInfo).toMatch(/29 abr \u2013 1 may · d\u00eda por confirmar/);
    expect(c.fullDate).toMatch(/29 abr \u2013 1 may · d\u00eda por confirmar/);
  });
  it("a confirmed range has no 'por confirmar' note on the day", () => {
    const c = vm({ date_end: "2027-05-01" });
    expect(c.dateConfirmed).toBe(true);
    expect(c.fullDate).toBe("29 abr \u2013 1 may");
  });
  it("a single day is unchanged", () => {
    const c = vm({});
    expect(c.dateEnd).toBeNull();
    expect(c.dateConfirmed).toBe(true);
  });
  it("formatDateRange", () => {
    expect(formatDateRange("2027-04-29", "2027-05-01", "es")).toBe("29 abr \u2013 1 may");
  });
});

describe("events in progress and SEO text", () => {
  const fest = { ...base, date_end: "2027-05-01", date_confirmed: false };
  it("upcoming keeps a festival in progress and drops a finished one", async () => {
    const { upcoming } = await import("../worker/concerts.js");
    expect(upcoming([fest], "2027-04-30")).toHaveLength(1);
    expect(upcoming([fest], "2027-05-01")).toHaveLength(1);
    expect(upcoming([fest], "2027-05-02")).toHaveLength(0);
  });
  it("dateText shows the range and the TBC note", async () => {
    const { dateText } = await import("../worker/seo.js");
    expect(dateText(base)).toBe("2027-04-29");
    expect(dateText({ ...base, date_end: "2027-05-01" })).toBe("2027-04-29 / 2027-05-01");
    expect(dateText(fest)).toContain("por confirmar");
  });
});
