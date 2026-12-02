import { describe, expect, it } from "vitest";
import { formatearFecha } from "../web/src/formato.js";

describe("formatearFecha", () => {
  it("en español incluye día de la semana, día, mes abreviado y año", () => {
    const texto = formatearFecha("2027-01-15", "es");
    expect(texto).toContain("15");
    expect(texto).toContain("ene");
    expect(texto).toContain("2027");
    expect(texto).toContain("vie"); // 15/01/2027 es viernes
  });

  it("no desplaza el día por la zona horaria (1 de mayo de 2027 es sábado)", () => {
    const texto = formatearFecha("2027-05-01", "es");
    expect(texto).toMatch(/\b1\b/);
    expect(texto).toContain("may");
    expect(texto).toContain("sáb");
    expect(texto).not.toContain("30");
  });

  it("el locale es parametrizable", () => {
    expect(formatearFecha("2027-01-15", "en")).toContain("Jan");
  });

  it("español por defecto", () => {
    expect(formatearFecha("2027-01-15")).toBe(formatearFecha("2027-01-15", "es"));
  });
});
