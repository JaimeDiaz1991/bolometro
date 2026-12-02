import { describe, expect, it } from "vitest";
import { modeloDeVista } from "../web/src/vista.js";

const DATOS = {
  artista: "Itaca Band",
  actualizado_el: "2026-12-02",
  hoy: "2026-12-02",
  fuentes: ["https://ejemplo.org/agenda", "http://insegura.org"],
  conciertos: [
    { fecha: "2027-01-15", hora: "21:00", ciudad: "Bilbao", recinto: "Stage Live",
      url_entradas: "https://entradas.example/x", fuente: "https://ejemplo.org/agenda" },
    { fecha: "2027-01-16", hora: null, ciudad: "Madrid", recinto: "Sala Mon",
      url_entradas: "http://entradas.example/y", fuente: "https://ejemplo.org/agenda" },
    { fecha: "2027-01-17", hora: null, ciudad: "Murcia", recinto: "GBC",
      url_entradas: "javascript:alert(1)", fuente: "https://ejemplo.org/agenda" },
  ],
};

describe("modeloDeVista", () => {
  const vista = modeloDeVista(DATOS);

  it("añade «· HH:MM» solo si hay hora", () => {
    expect(vista.conciertos[0].cuando).toMatch(/ · 21:00$/);
    expect(vista.conciertos[1].cuando).not.toContain("·");
  });

  it("conserva fecha ISO, ciudad y recinto", () => {
    expect(vista.conciertos[0]).toMatchObject({ fecha: "2027-01-15", ciudad: "Bilbao", recinto: "Stage Live" });
  });

  it("enlace de entradas solo si es https", () => {
    expect(vista.conciertos.map((c) => c.entradas)).toEqual(["https://entradas.example/x", null, null]);
  });

  it("fuentes solo https y con texto sin «https://»", () => {
    expect(vista.fuentes).toEqual([{ url: "https://ejemplo.org/agenda", texto: "ejemplo.org/agenda" }]);
  });

  it("expone la fecha de actualización", () => {
    expect(vista.actualizado).toBe("2026-12-02");
  });

  it("tolera fuentes ausentes y lista vacía", () => {
    const v = modeloDeVista({ actualizado_el: "2026-12-02", conciertos: [] });
    expect(v.fuentes).toEqual([]);
    expect(v.conciertos).toEqual([]);
  });
});
