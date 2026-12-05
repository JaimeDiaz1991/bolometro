import { describe, expect, it } from "vitest";
import {
  addDays, dateRange, daysBetween, madridOffsetString, madridToUtcMs, parsePlainDate,
  relativeDays, formatPlainDate, weekdayMonday0, todayInMadrid,
} from "../web/src/shared/dates.ts";

describe("dates", () => {
  it("valida fechas reales", () => {
    expect(parsePlainDate("2028-02-29")).not.toBeNull();
    expect(parsePlainDate("2027-02-29")).toBeNull();
    expect(parsePlainDate("2027-13-01")).toBeNull();
    expect(parsePlainDate("x")).toBeNull();
  });
  it("zone-free arithmetic", () => {
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
    expect(addDays("2027-12-31", 1)).toBe("2028-01-01");
    expect(daysBetween("2027-03-27", "2027-03-29")).toBe(2);
    expect(weekdayMonday0("2027-02-05")).toBe(4); // viernes
  });
  it("DST change: last Sunday of March and October (2027: Mar 28, Oct 31)", () => {
    expect(madridOffsetString("2027-03-27", "23:59")).toBe("+01:00");
    expect(madridOffsetString("2027-03-28", "00:30")).toBe("+01:00");
    expect(madridOffsetString("2027-03-28", "03:30")).toBe("+02:00");
    expect(madridOffsetString("2027-10-30", "23:00")).toBe("+02:00");
    expect(madridOffsetString("2027-10-31", "01:30")).toBe("+02:00");
    expect(madridOffsetString("2027-10-31", "03:30")).toBe("+01:00");
    expect(madridOffsetString("2027-07-15", "21:00")).toBe("+02:00");
    expect(madridOffsetString("2027-01-15", "21:00")).toBe("+01:00");
  });
  it("coincide con Intl para todo 2026-2028 (cada hora de las 00:00 a 23:00)", () => {
    const fmt = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Madrid", timeZoneName: "longOffset" });
    let d = "2026-01-01";
    while (d < "2029-01-01") {
      for (const h of ["00:00", "04:00", "12:00", "23:00"]) {
        const ms = madridToUtcMs(d, h);
        const o = fmt.formatToParts(ms).find((p) => p.type === "timeZoneName").value.replace("GMT", "");
        expect(madridOffsetString(d, h), `${d} ${h}`).toBe(o);
      }
      d = addDays(d, 1);
    }
  });
  it("after-midnight concert: the day stays, the UTC instant moves", () => {
    expect(new Date(madridToUtcMs("2027-07-15", "00:30")).toISOString()).toBe("2027-07-14T22:30:00.000Z");
  });
  it("rangos de festival", () => {
    expect(dateRange("2027-04-29", "2027-05-01").days).toBe(3);
    expect(dateRange("2027-05-01", "2027-04-29")).toBeNull();
  });
  it("Intl: formato y relativo por idioma", () => {
    expect(formatPlainDate("2027-02-05", "es", { day: "numeric", month: "long" })).toBe("5 de febrero");
    expect(relativeDays("2027-02-08", "2027-02-05", "es")).toBe("dentro de 3 d\u00edas");
    expect(relativeDays("2027-02-08", "2027-02-05", "en")).toBe("in 3 days");
  });
  it("hoy en Madrid pasada la medianoche", () => {
    expect(todayInMadrid(new Date(Date.UTC(2027, 0, 14, 23, 30)))).toBe("2027-01-15");
  });
});
