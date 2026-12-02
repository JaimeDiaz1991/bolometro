import { describe, expect, it } from "vitest";
import { MENSAJES, t } from "../web/src/mensajes.js";

describe("t()", () => {
  it("devuelve los textos del catálogo en español", () => {
    expect(t("sinConciertos")).toBe("No hay conciertos anunciados.");
    expect(t("entradas")).toBe("Entradas");
    expect(t("fuentes")).toBe("Fuentes:");
    expect(t("reintentar")).toBe("Reintentar");
  });

  it("sustituye parámetros", () => {
    expect(t("actualizado", { fecha: "2026-12-02" })).toBe("Última actualización: 2026-12-02");
  });

  it("una clave desconocida devuelve la propia clave", () => {
    expect(t("no-existe")).toBe("no-existe");
  });

  it("el catálogo tiene español", () => {
    expect(Object.keys(MENSAJES)).toContain("es");
  });
});
