import { describe, expect, it } from "vitest";
import { MESSAGES, t } from "../web/src/messages.js";

describe("t()", () => {
  it("devuelve los textos del catálogo en español", () => {
    expect(t("noConcerts")).toBe("No hay conciertos anunciados.");
    expect(t("tickets")).toBe("Entradas");
    expect(t("sources")).toBe("Fuentes:");
    expect(t("retry")).toBe("Reintentar");
    expect(t("loading")).toBe("Cargando conciertos…");
    expect(t("error")).toBe("No se pudieron cargar los conciertos.");
  });

  it("sustituye parámetros", () => {
    expect(t("updated", { date: "2026-12-02" })).toBe("Última actualización: 2026-12-02");
  });

  it("una clave desconocida devuelve la propia clave", () => {
    expect(t("no-existe")).toBe("no-existe");
  });

  it("el catálogo tiene español con las claves en inglés", () => {
    expect(Object.keys(MESSAGES)).toContain("es");
    expect(Object.keys(MESSAGES.es).sort()).toEqual(
      ["error", "loading", "noConcerts", "retry", "sources", "tickets", "updated"],
    );
  });
});
