// Lógica pura del Worker: filtrado, orden, zona horaria y saneado de URLs.
import { describe, expect, it } from "vitest";
import { concertsResponse, isHttps, todayInMadrid, upcoming } from "../worker/concerts.js";

const TODAY = "2026-12-02";

function concert(date, { time = null, city = "Barcelona", url = null, source = "https://ejemplo.org/agenda" } = {}) {
  return {
    date, time, city, venue: "Sala Apolo", ticket_url: url,
    source, checked_on: TODAY,
  };
}

describe("upcoming", () => {
  it("excluye ayer e incluye hoy y mañana", () => {
    const yesterday = concert("2026-12-01");
    const today = concert("2026-12-02");
    const tomorrow = concert("2026-12-03");
    expect(upcoming([yesterday, today, tomorrow], TODAY)).toEqual([today, tomorrow]);
  });

  it("ordena ascendente por fecha", () => {
    const a = concert("2027-03-01");
    const b = concert("2027-01-15");
    const c = concert("2027-02-10");
    expect(upcoming([a, b, c], TODAY)).toEqual([b, c, a]);
  });

  it("misma fecha: por hora y sin hora al final", () => {
    const noTime = concert("2027-01-15", { city: "Aaa" });
    const late = concert("2027-01-15", { time: "21:00" });
    const early = concert("2027-01-15", { time: "18:30" });
    expect(upcoming([noTime, late, early], TODAY)).toEqual([early, late, noTime]);
  });

  it("misma fecha y hora: por ciudad", () => {
    const valencia = concert("2027-01-15", { time: "21:00", city: "Valencia" });
    const bilbao = concert("2027-01-15", { time: "21:00", city: "Bilbao" });
    const madrid = concert("2027-01-15", { time: "21:00", city: "Madrid" });
    expect(upcoming([valencia, bilbao, madrid], TODAY)).toEqual([bilbao, madrid, valencia]);
  });

  it("misma fecha y hora: ordena las ciudades con acento como en español", () => {
    // Con comparación de texto plana «Ávila» quedaría la última
    const bilbao = concert("2027-01-15", { time: "21:00", city: "Bilbao" });
    const avila = concert("2027-01-15", { time: "21:00", city: "Ávila" });
    const zaragoza = concert("2027-01-15", { time: "21:00", city: "Zaragoza" });
    expect(upcoming([bilbao, avila, zaragoza], TODAY).map((c) => c.city)).toEqual(["Ávila", "Bilbao", "Zaragoza"]);
  });

  it("lista vacía y todos pasados", () => {
    expect(upcoming([], TODAY)).toEqual([]);
    expect(upcoming([concert("2025-05-01")], TODAY)).toEqual([]);
  });

  it("no muta la lista de entrada", () => {
    const list = [concert("2027-03-01"), concert("2027-01-15")];
    const copy = structuredClone(list);
    upcoming(list, TODAY);
    expect(list).toEqual(copy);
  });
});

describe("todayInMadrid", () => {
  it("en invierno (UTC+1) ya es el día siguiente a las 23:30 UTC", () => {
    expect(todayInMadrid(new Date("2026-12-01T23:30:00Z"))).toBe("2026-12-02");
  });

  it("en verano (UTC+2) ya es el día siguiente a las 22:30 UTC", () => {
    expect(todayInMadrid(new Date("2027-07-01T22:30:00Z"))).toBe("2027-07-02");
  });

  it("a mediodía coincide con la fecha UTC", () => {
    expect(todayInMadrid(new Date("2027-01-15T12:00:00Z"))).toBe("2027-01-15");
  });
});

describe("isHttps", () => {
  it("solo acepta cadenas que empiezan por https://", () => {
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
    sources: ["https://buena.org/agenda", "http://insegura.org", "javascript:alert(1)"],
    concerts: [
      concert("2027-01-17", { url: "http://entradas.example/y" }),
      concert("2027-01-15", { time: "21:00", url: "https://entradas.example/x" }),
      concert("2027-01-18", { url: "javascript:alert(1)" }),
      concert("2026-11-30", { url: "https://entradas.example/pasado" }),
    ],
  };

  it("devuelve la forma acordada, filtrada y ordenada", () => {
    const r = concertsResponse(data, TODAY);
    expect(Object.keys(r).sort()).toEqual(["artist", "concerts", "sources", "today", "updated_on"]);
    expect(r.artist).toBe("Itaca Band");
    expect(r.updated_on).toBe("2026-12-02");
    expect(r.today).toBe(TODAY);
    expect(r.concerts.map((c) => c.date)).toEqual(["2027-01-15", "2027-01-17", "2027-01-18"]);
    for (const c of r.concerts) {
      expect(Object.keys(c).sort()).toEqual(["city", "date", "source", "ticket_url", "time", "venue"]);
    }
  });

  it("quita URLs de entradas y fuentes que no son https", () => {
    const r = concertsResponse(data, TODAY);
    expect(r.sources).toEqual(["https://buena.org/agenda"]);
    expect(r.concerts.map((c) => c.ticket_url)).toEqual(["https://entradas.example/x", null, null]);
  });

  it("la fuente de cada concierto se sanea: http, javascript: o ausente pasan a null", () => {
    const { source, ...noSource } = concert("2027-01-19");
    const r = concertsResponse({
      ...data,
      concerts: [
        concert("2027-01-15", { source: "https://buena.org/x" }),
        concert("2027-01-16", { source: "http://insegura.org/x" }),
        concert("2027-01-17", { source: "javascript:alert(1)" }),
        noSource,
      ],
    }, TODAY);
    expect(r.concerts.map((c) => c.source)).toEqual(["https://buena.org/x", null, null, null]);
  });

  it("hora ausente se normaliza a null", () => {
    const { time, ...noTime } = concert("2027-01-15");
    const r = concertsResponse({ ...data, concerts: [noTime] }, TODAY);
    expect(r.concerts[0].time).toBeNull();
  });

  it("no expone checked_on", () => {
    const r = concertsResponse(data, TODAY);
    expect(r.concerts[0]).not.toHaveProperty("checked_on");
  });

  it("no muta los datos de entrada", () => {
    const copy = structuredClone(data);
    concertsResponse(data, TODAY);
    expect(data).toEqual(copy);
  });

  it("tolera fuentes ausentes", () => {
    const { sources, ...noSources } = data;
    expect(concertsResponse(noSources, TODAY).sources).toEqual([]);
  });
});
