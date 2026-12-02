// Lógica pura del Worker: filtrado, orden, zona horaria y saneado de URLs.
import { describe, expect, it } from "vitest";
import {
  claveCache, coincideEtag, esHttps, hoyEnMadrid, proximos, respuestaConciertos, segundosHastaMedianoche, sha256Hex,
} from "../worker/conciertos.js";

const HOY = "2026-12-02";

function concierto(fecha, { hora = null, ciudad = "Barcelona", url = null } = {}) {
  return {
    fecha, hora, ciudad, recinto: "Sala Apolo", url_entradas: url,
    fuente: "https://ejemplo.org/agenda", comprobado_el: HOY,
  };
}

describe("proximos", () => {
  it("excluye ayer e incluye hoy y mañana", () => {
    const ayer = concierto("2026-12-01");
    const deHoy = concierto("2026-12-02");
    const manana = concierto("2026-12-03");
    expect(proximos([ayer, deHoy, manana], HOY)).toEqual([deHoy, manana]);
  });

  it("ordena ascendente por fecha", () => {
    const a = concierto("2027-03-01");
    const b = concierto("2027-01-15");
    const c = concierto("2027-02-10");
    expect(proximos([a, b, c], HOY)).toEqual([b, c, a]);
  });

  it("misma fecha: por hora y sin hora al final", () => {
    const sinHora = concierto("2027-01-15", { ciudad: "Aaa" });
    const tarde = concierto("2027-01-15", { hora: "21:00" });
    const pronto = concierto("2027-01-15", { hora: "18:30" });
    expect(proximos([sinHora, tarde, pronto], HOY)).toEqual([pronto, tarde, sinHora]);
  });

  it("misma fecha y hora: por ciudad", () => {
    const valencia = concierto("2027-01-15", { hora: "21:00", ciudad: "Valencia" });
    const bilbao = concierto("2027-01-15", { hora: "21:00", ciudad: "Bilbao" });
    const madrid = concierto("2027-01-15", { hora: "21:00", ciudad: "Madrid" });
    expect(proximos([valencia, bilbao, madrid], HOY)).toEqual([bilbao, madrid, valencia]);
  });

  it("lista vacía y todos pasados", () => {
    expect(proximos([], HOY)).toEqual([]);
    expect(proximos([concierto("2025-05-01")], HOY)).toEqual([]);
  });

  it("no muta la lista de entrada", () => {
    const lista = [concierto("2027-03-01"), concierto("2027-01-15")];
    const copia = structuredClone(lista);
    proximos(lista, HOY);
    expect(lista).toEqual(copia);
  });
});

describe("hoyEnMadrid", () => {
  it("en invierno (UTC+1) ya es el día siguiente a las 23:30 UTC", () => {
    expect(hoyEnMadrid(new Date("2026-12-01T23:30:00Z"))).toBe("2026-12-02");
  });

  it("en verano (UTC+2) ya es el día siguiente a las 22:30 UTC", () => {
    expect(hoyEnMadrid(new Date("2027-07-01T22:30:00Z"))).toBe("2027-07-02");
  });

  it("a mediodía coincide con la fecha UTC", () => {
    expect(hoyEnMadrid(new Date("2027-01-15T12:00:00Z"))).toBe("2027-01-15");
  });
});

describe("esHttps", () => {
  it("solo acepta cadenas que empiezan por https://", () => {
    expect(esHttps("https://a.org")).toBe(true);
    expect(esHttps("http://a.org")).toBe(false);
    expect(esHttps("javascript:alert(1)")).toBe(false);
    expect(esHttps("HTTPS://a.org")).toBe(false);
    expect(esHttps(null)).toBe(false);
    expect(esHttps(undefined)).toBe(false);
    expect(esHttps(3)).toBe(false);
  });
});

describe("respuestaConciertos", () => {
  const datos = {
    artista: "Itaca Band",
    actualizado_el: "2026-12-02",
    fuentes: ["https://buena.org/agenda", "http://insegura.org", "javascript:alert(1)"],
    conciertos: [
      concierto("2027-01-17", { url: "http://entradas.example/y" }),
      concierto("2027-01-15", { hora: "21:00", url: "https://entradas.example/x" }),
      concierto("2027-01-18", { url: "javascript:alert(1)" }),
      concierto("2026-11-30", { url: "https://entradas.example/pasado" }),
    ],
  };

  it("devuelve la forma acordada, filtrada y ordenada", () => {
    const r = respuestaConciertos(datos, HOY);
    expect(Object.keys(r).sort()).toEqual(["actualizado_el", "artista", "conciertos", "fuentes", "hoy"]);
    expect(r.artista).toBe("Itaca Band");
    expect(r.actualizado_el).toBe("2026-12-02");
    expect(r.hoy).toBe(HOY);
    expect(r.conciertos.map((c) => c.fecha)).toEqual(["2027-01-15", "2027-01-17", "2027-01-18"]);
    expect(Object.keys(r.conciertos[0]).sort()).toEqual(
      ["ciudad", "fecha", "fuente", "hora", "recinto", "url_entradas"],
    );
  });

  it("quita URLs de entradas y fuentes que no son https", () => {
    const r = respuestaConciertos(datos, HOY);
    expect(r.fuentes).toEqual(["https://buena.org/agenda"]);
    expect(r.conciertos.map((c) => c.url_entradas)).toEqual(["https://entradas.example/x", null, null]);
  });

  it("hora ausente se normaliza a null", () => {
    const { hora, ...sinHora } = concierto("2027-01-15");
    const r = respuestaConciertos({ ...datos, conciertos: [sinHora] }, HOY);
    expect(r.conciertos[0].hora).toBeNull();
  });

  it("no muta los datos de entrada", () => {
    const copia = structuredClone(datos);
    respuestaConciertos(datos, HOY);
    expect(datos).toEqual(copia);
  });

  it("tolera fuentes ausentes", () => {
    const { fuentes, ...sinFuentes } = datos;
    expect(respuestaConciertos(sinFuentes, HOY).fuentes).toEqual([]);
  });
});

describe("sha256Hex", () => {
  it("es determinista y devuelve 32 caracteres hex", async () => {
    const a = await sha256Hex("hola");
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(await sha256Hex("hola")).toBe(a);
    expect(await sha256Hex("adios")).not.toBe(a);
  });
});

describe("coincideEtag con valores nulos", () => {
  it("devuelve false si el etag es null/undefined", () => {
    expect(coincideEtag('"a"', null)).toBe(false);
    expect(coincideEtag("*", undefined)).toBe(false);
  });
});

describe("coincideEtag", () => {
  const etag = '"abc"';
  it.each([
    ['"abc"', true],
    ['W/"abc"', true],
    ['"zzz", "abc"', true],
    ["*", true],
    ['"otro"', false],
    ["", false],
    [null, false],
  ])("If-None-Match %s -> %s", (cabecera, esperado) => {
    expect(coincideEtag(cabecera, etag)).toBe(esperado);
  });
});

describe("claveCache", () => {
  it("cambia con la fecha y con los datos, y es un GET sintético", async () => {
    const base = await claveCache({ a: 1 }, "2026-12-02");
    expect(base.method).toBe("GET");
    expect(base.url).not.toBe((await claveCache({ a: 1 }, "2026-12-03")).url);
    expect(base.url).not.toBe((await claveCache({ a: 2 }, "2026-12-02")).url);
    expect(base.url).toBe((await claveCache({ a: 1 }, "2026-12-02")).url);
  });
});

describe("segundosHastaMedianoche", () => {
  it("23:30 en Madrid -> 1800 s", () => {
    expect(segundosHastaMedianoche(new Date("2026-12-01T22:30:00Z"))).toBe(1800);
  });
  it("00:30 en Madrid -> 84600 s", () => {
    expect(segundosHastaMedianoche(new Date("2026-12-01T23:30:00Z"))).toBe(84600);
  });
  it("día de 23 h (marzo): 00:30 -> 81000 s", () => {
    expect(segundosHastaMedianoche(new Date("2026-03-28T23:30:00Z"))).toBe(81000);
  });
  it("día de 25 h (octubre): se limita a 86400 y 23:30 -> 1800 s", () => {
    expect(segundosHastaMedianoche(new Date("2026-10-24T22:30:00Z"))).toBe(86400);
    expect(segundosHastaMedianoche(new Date("2026-10-25T22:30:00Z"))).toBe(1800);
  });
  it("justo en la medianoche -> 86400; un segundo antes -> 1", () => {
    expect(segundosHastaMedianoche(new Date("2026-12-01T23:00:00Z"))).toBe(86400);
    expect(segundosHastaMedianoche(new Date("2026-12-01T22:59:59Z"))).toBe(1);
  });
  it("nunca baja de 1 ni supera 86400 en todo un año", () => {
    for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2027, 0, 1); t += 1800_000) {
      const s = segundosHastaMedianoche(new Date(t));
      expect(s).toBeGreaterThanOrEqual(1);
      expect(s).toBeLessThanOrEqual(86400);
    }
  });
});
