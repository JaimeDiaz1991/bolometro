import { describe, expect, it, vi } from "vitest";
import { API_URL, fetchConcerts } from "../web/src/api.js";

function response(body, status = 200) {
  return new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status, headers: { "content-type": "application/json" },
  });
}

describe("fetchConcerts", () => {
  it("devuelve los datos si la respuesta es correcta", async () => {
    const data = { updated_on: "2026-12-02", sources: [], concerts: [] };
    const fakeFetch = vi.fn(async () => response(data));
    await expect(fetchConcerts(fakeFetch)).resolves.toEqual(data);
    expect(fakeFetch).toHaveBeenCalledWith(API_URL, expect.anything());
    expect(API_URL).toBe("/api/concerts");
  });

  it("lanza error si el servidor responde 500", async () => {
    await expect(fetchConcerts(async () => response({ error: "x" }, 500))).rejects.toThrow(/500/);
  });

  it("lanza error si el JSON no trae la lista de conciertos", async () => {
    await expect(fetchConcerts(async () => response({ sources: [] }))).rejects.toThrow(/conciertos/);
  });

  it("lanza error si el cuerpo no es JSON", async () => {
    await expect(fetchConcerts(async () => response("<html>"))).rejects.toThrow();
  });

  it("propaga el error de red", async () => {
    await expect(fetchConcerts(async () => { throw new TypeError("sin red"); })).rejects.toThrow("sin red");
  });
});
