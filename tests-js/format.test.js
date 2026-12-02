import { describe, expect, it } from "vitest";
import { formatDate } from "../web/src/format.js";

describe("formatDate", () => {
  it("en español incluye día de la semana, día, mes abreviado y año", () => {
    const text = formatDate("2027-01-15", "es");
    expect(text).toContain("15");
    expect(text).toContain("ene");
    expect(text).toContain("2027");
    expect(text).toContain("vie"); // 15/01/2027 es viernes
  });

  it("no desplaza el día por la zona horaria (1 de mayo de 2027 es sábado)", () => {
    const text = formatDate("2027-05-01", "es");
    expect(text).toMatch(/\b1\b/);
    expect(text).toContain("may");
    expect(text).toContain("sáb");
    expect(text).not.toContain("30");
  });

  it("el locale es parametrizable", () => {
    expect(formatDate("2027-01-15", "en")).toContain("Jan");
  });

  it("español por defecto", () => {
    expect(formatDate("2027-01-15")).toBe(formatDate("2027-01-15", "es"));
  });
});
