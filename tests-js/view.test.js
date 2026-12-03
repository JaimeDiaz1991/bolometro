import { describe, expect, it } from "vitest";
import { toViewModel } from "../web/src/view.js";

const DATA = {
  artist: "Itaca Band",
  updated_on: "2026-12-02",
  today: "2026-12-02",
  sources: ["https://example.org/agenda", "http://insegura.org"],
  concerts: [
    { date: "2027-01-15", time: "21:00", city: "Bilbao", venue: "Stage Live",
      ticket_url: "https://entradas.example/x", source: "https://example.org/agenda" },
    { date: "2027-01-16", time: null, city: "Madrid", venue: "Sala Mon",
      ticket_url: "http://entradas.example/y", source: "https://example.org/agenda" },
    { date: "2027-01-17", time: null, city: "Murcia", venue: "GBC",
      ticket_url: "javascript:alert(1)", source: "https://example.org/agenda" },
  ],
};

describe("toViewModel", () => {
  const view = toViewModel(DATA);

  it("has the agreed keys", () => {
    expect(Object.keys(view).sort()).toEqual(["concerts", "sources", "updated"]);
    expect(Object.keys(view.concerts[0]).sort()).toEqual(["city", "date", "ticketUrl", "time", "timePending", "venue", "when"]);
    expect(Object.keys(view.sources[0]).sort()).toEqual(["text", "url"]);
  });

  it("adds the time suffix when there is a time", () => {
    expect(view.concerts[0].when).toMatch(/ · 21:00$/);
    expect(view.concerts[0].timePending).toBe(false);
  });

  it("without time it shows \"Hora por confirmar\" and flags timePending", () => {
    expect(view.concerts[1].when).toMatch(/ · Hora por confirmar$/);
    expect(view.concerts[1].timePending).toBe(true);
  });

  it("with doors and time it adds \"Puertas HH:MM\"", () => {
    const v = toViewModel({ concerts: [{ date: "2027-01-15", time: "21:00", doors: "20:00" }] });
    expect(v.concerts[0].when).toMatch(/ · 21:00 · Puertas 20:00$/);
    expect(v.concerts[0].timePending).toBe(false);
  });

  it("with doors and no time it shows both texts", () => {
    const v = toViewModel({ concerts: [{ date: "2027-01-15", time: null, doors: "20:00" }] });
    expect(v.concerts[0].when).toMatch(/ · Puertas 20:00 · Hora por confirmar$/);
    expect(v.concerts[0].timePending).toBe(true);
  });

  it("an empty-string time counts as no time", () => {
    const v = toViewModel({ concerts: [{ date: "2027-01-15", time: "" }] });
    expect(v.concerts[0].when).toMatch(/ · Hora por confirmar$/);
    expect(v.concerts[0].timePending).toBe(true);
  });

  it("texts follow the given locale", () => {
    const v = toViewModel({ concerts: [{ date: "2027-01-15", time: null, doors: "20:00" }] }, "en");
    expect(v.concerts[0].when).toMatch(/ · Doors 20:00 · Time to be confirmed$/);
  });

  it("keeps ISO date, city and venue", () => {
    expect(view.concerts[0]).toMatchObject({ date: "2027-01-15", city: "Bilbao", venue: "Stage Live" });
  });

  it("exposes time and ticketUrl (only if https)", () => {
    expect(view.concerts.map((c) => c.time)).toEqual(["21:00", null, null]);
    expect(view.concerts.map((c) => c.ticketUrl)).toEqual(["https://entradas.example/x", null, null]);
  });

  it("sources only https, with text without the https:// prefix", () => {
    expect(view.sources).toEqual([{ url: "https://example.org/agenda", text: "example.org/agenda" }]);
  });

  it("formats the date with the given locale", () => {
    expect(toViewModel(DATA, "en").concerts[0].when).toContain("Jan");
    expect(toViewModel(DATA, "es").concerts[0].when).toContain("ene");
  });

  it("exposes the update date", () => {
    expect(view.updated).toBe("2026-12-02");
  });

  it("tolerates missing sources and an empty list", () => {
    const v = toViewModel({ updated_on: "2026-12-02", concerts: [] });
    expect(v.sources).toEqual([]);
    expect(v.concerts).toEqual([]);
  });
});
