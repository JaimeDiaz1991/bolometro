import { describe, expect, it } from "vitest";
import { toViewModel } from "../web/src/view.js";

const DATA = {
  artist: "Itaca Band",
  updated_on: "2026-12-02",
  today: "2026-12-02",
  sources: ["https://ejemplo.org/agenda", "http://insegura.org"],
  concerts: [
    { date: "2027-01-15", time: "21:00", city: "Bilbao", venue: "Stage Live",
      ticket_url: "https://entradas.example/x", source: "https://ejemplo.org/agenda" },
    { date: "2027-01-16", time: null, city: "Madrid", venue: "Sala Mon",
      ticket_url: "http://entradas.example/y", source: "https://ejemplo.org/agenda" },
    { date: "2027-01-17", time: null, city: "Murcia", venue: "GBC",
      ticket_url: "javascript:alert(1)", source: "https://ejemplo.org/agenda" },
  ],
};

describe("toViewModel", () => {
  const view = toViewModel(DATA);

  it("tiene las claves acordadas", () => {
    expect(Object.keys(view).sort()).toEqual(["concerts", "sources", "updated"]);
    expect(Object.keys(view.concerts[0]).sort()).toEqual(["city", "date", "tickets", "venue", "when"]);
    expect(Object.keys(view.sources[0]).sort()).toEqual(["text", "url"]);
  });

  it("añade «· HH:MM» solo si hay hora", () => {
    expect(view.concerts[0].when).toMatch(/ · 21:00$/);
    expect(view.concerts[1].when).not.toContain("·");
  });

  it("conserva fecha ISO, ciudad y recinto", () => {
    expect(view.concerts[0]).toMatchObject({ date: "2027-01-15", city: "Bilbao", venue: "Stage Live" });
  });

  it("enlace de entradas solo si es https", () => {
    expect(view.concerts.map((c) => c.tickets)).toEqual(["https://entradas.example/x", null, null]);
  });

  it("fuentes solo https y con texto sin «https://»", () => {
    expect(view.sources).toEqual([{ url: "https://ejemplo.org/agenda", text: "ejemplo.org/agenda" }]);
  });

  it("expone la fecha de actualización", () => {
    expect(view.updated).toBe("2026-12-02");
  });

  it("tolera fuentes ausentes y lista vacía", () => {
    const v = toViewModel({ updated_on: "2026-12-02", concerts: [] });
    expect(v.sources).toEqual([]);
    expect(v.concerts).toEqual([]);
  });
});
