import { describe, expect, it, vi } from "vitest";
import { obtenerConciertos, URL_API } from "../web/src/api.js";

function respuesta(cuerpo, status = 200) {
  return new Response(typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo), {
    status, headers: { "content-type": "application/json" },
  });
}

describe("obtenerConciertos", () => {
  it("devuelve los datos si la respuesta es correcta", async () => {
    const datos = { actualizado_el: "2026-12-02", fuentes: [], conciertos: [] };
    const fetchFalso = vi.fn(async () => respuesta(datos));
    await expect(obtenerConciertos(fetchFalso)).resolves.toEqual(datos);
    expect(fetchFalso).toHaveBeenCalledWith(URL_API, expect.anything());
    expect(URL_API).toBe("/api/conciertos");
  });

  it("lanza error si el servidor responde 500", async () => {
    await expect(obtenerConciertos(async () => respuesta({ error: "x" }, 500))).rejects.toThrow(/500/);
  });

  it("lanza error si el JSON no trae la lista de conciertos", async () => {
    await expect(obtenerConciertos(async () => respuesta({ fuentes: [] }))).rejects.toThrow(/conciertos/);
  });

  it("lanza error si el cuerpo no es JSON", async () => {
    await expect(obtenerConciertos(async () => respuesta("<html>"))).rejects.toThrow();
  });

  it("propaga el error de red", async () => {
    await expect(obtenerConciertos(async () => { throw new TypeError("sin red"); })).rejects.toThrow("sin red");
  });
});
