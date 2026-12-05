import { describe, expect, it } from "vitest";
import { addMonths, adjacentConcertMonth, buildMonthGrid, initialMonth, monthLabel, monthTitle, weekdayLabels } from "../web/src/calendar.js";

const c = (date) => ({ date, city: "X", venue: "Y" });

describe("initialMonth", () => {
  it("uses the month of the first upcoming concert", () => {
    expect(initialMonth([c("2026-11-01"), c("2027-02-05"), c("2027-03-01")], "2026-12-03"))
      .toEqual({ year: 2027, month: 2 });
  });
  it("crosses the year", () => {
    expect(initialMonth([c("2027-01-15")], "2026-12-31")).toEqual({ year: 2027, month: 1 });
  });
  it("with only past concerts uses the last one", () => {
    expect(initialMonth([c("2026-05-01"), c("2026-07-09")], "2026-12-03")).toEqual({ year: 2026, month: 7 });
  });
  it("without concerts uses the current month", () => {
    expect(initialMonth([], "2026-12-03")).toEqual({ year: 2026, month: 12 });
  });
  it("ignores invalid dates", () => {
    expect(initialMonth([c("nope"), c("2027-02-30"), c("2027-04-02")], "2026-12-03"))
      .toEqual({ year: 2027, month: 4 });
  });
});

describe("addMonths", () => {
  it("goes from December to January of the next year", () => {
    expect(addMonths({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
  });
  it("goes from January to December of the previous year", () => {
    expect(addMonths({ year: 2027, month: 1 }, -1)).toEqual({ year: 2026, month: 12 });
  });
  it("handles several months", () => {
    expect(addMonths({ year: 2026, month: 11 }, 15)).toEqual({ year: 2028, month: 2 });
  });
});

describe("buildMonthGrid", () => {
  it("starts weeks on Monday", () => {
    // 2027-02-01 is a Monday
    const grid = buildMonthGrid({ year: 2027, month: 2 }, []);
    expect(grid[0][0]).toMatchObject({ date: "2027-02-01", inMonth: true, day: 1 });
    expect(grid).toHaveLength(4); // non-leap February starting on Monday
    expect(grid.every((week) => week.length === 7)).toBe(true);
  });
  it("leap February has 29 days in month", () => {
    const days = buildMonthGrid({ year: 2028, month: 2 }, []).flat().filter((x) => x.inMonth);
    expect(days).toHaveLength(29);
  });
  it("non-leap February has 28 days in month", () => {
    const days = buildMonthGrid({ year: 2027, month: 2 }, []).flat().filter((x) => x.inMonth);
    expect(days).toHaveLength(28);
  });
  it("fills days outside the month", () => {
    // 2026-12-01 is a Tuesday: Monday 2026-11-30 comes first
    const grid = buildMonthGrid({ year: 2026, month: 12 }, []);
    expect(grid[0][0]).toMatchObject({ date: "2026-11-30", inMonth: false });
    const last = grid.at(-1).at(-1);
    expect(last).toMatchObject({ date: "2027-01-03", inMonth: false });
  });
  it("assigns concerts to the right day, several on the same day", () => {
    const a = c("2027-01-15");
    const b = c("2027-01-15");
    const grid = buildMonthGrid({ year: 2027, month: 1 }, [a, b, c("2027-01-16")]);
    const cells = grid.flat();
    expect(cells.find((x) => x.date === "2027-01-15").concerts).toEqual([a, b]);
    expect(cells.find((x) => x.date === "2027-01-16").concerts).toHaveLength(1);
    expect(cells.find((x) => x.date === "2027-01-17").concerts).toHaveLength(0);
  });
});

describe("labels", () => {
  it("gives 7 weekday labels and a month label", () => {
    expect(weekdayLabels("es")).toHaveLength(7);
    expect(new Set(weekdayLabels("en")).size).toBe(7);
    expect(monthLabel({ year: 2027, month: 1 }, "en")).toContain("2027");
  });

  it("capitalises only the first letter of the Spanish month label (BOLO-53)", () => {
    expect(monthTitle({ year: 2027, month: 2 }, "es")).toBe("Febrero de 2027");
    expect(monthTitle({ year: 2027, month: 2 }, "en")).toBe("February 2027");
  });
});

describe("buildMonthGrid with unconfirmed day (BOLO-55)", () => {
  it("does not mark any day for a concert with dateConfirmed=false", () => {
    const weeks = buildMonthGrid({ year: 2027, month: 4 }, [{ ...c("2027-04-29"), dateConfirmed: false }, c("2027-04-30")]);
    const cells = weeks.flat();
    expect(cells.find((x) => x.date === "2027-04-29").concerts).toHaveLength(0);
    expect(cells.find((x) => x.date === "2027-04-30").concerts).toHaveLength(1);
  });
});

describe("adjacentConcertMonth (BOLO-69)", () => {
  const list = ["2027-02-10", "2027-03-01", "2027-04-20", "2027-11-05", "2027-12-31"].map((date) => ({ date }));
  it("finds the next and previous month with concerts", () => {
    expect(adjacentConcertMonth(list, { year: 2027, month: 4 }, 1)).toEqual({ year: 2027, month: 11 });
    expect(adjacentConcertMonth(list, { year: 2027, month: 11 }, -1)).toEqual({ year: 2027, month: 4 });
    expect(adjacentConcertMonth(list, { year: 2027, month: 7 }, -1)).toEqual({ year: 2027, month: 4 });
  });
  it("crosses the year", () => {
    const l = [{ date: "2026-12-05" }, { date: "2027-02-01" }];
    expect(adjacentConcertMonth(l, { year: 2027, month: 1 }, -1)).toEqual({ year: 2026, month: 12 });
    expect(adjacentConcertMonth(l, { year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 2 });
  });
  it("returns null with nothing further and does not count the month itself", () => {
    expect(adjacentConcertMonth(list, { year: 2027, month: 12 }, 1)).toBeNull();
    expect(adjacentConcertMonth(list, { year: 2027, month: 2 }, -1)).toBeNull();
    expect(adjacentConcertMonth([{ date: "2027-05-01" }], { year: 2027, month: 5 }, 1)).toBeNull();
  });
  it("ignores invalid dates and unconfirmed days", () => {
    const l = [{ date: "x" }, { date: "2027-02-30" }, { date: "2027-06-10", dateConfirmed: false }, { date: "2027-08-01" }];
    expect(adjacentConcertMonth(l, { year: 2027, month: 1 }, 1)).toEqual({ year: 2027, month: 8 });
  });
  it("empty or undefined list gives null", () => {
    expect(adjacentConcertMonth([], { year: 2027, month: 1 }, 1)).toBeNull();
    expect(adjacentConcertMonth(undefined, { year: 2027, month: 1 }, -1)).toBeNull();
  });
});
