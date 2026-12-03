import { describe, expect, it, vi } from "vitest";
import { API_URL, fetchConcerts } from "../web/src/api.js";

function response(body, status = 200) {
  return new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status, headers: { "content-type": "application/json" },
  });
}

describe("fetchConcerts", () => {
  it("returns the data when the response is ok", async () => {
    const data = { updated_on: "2026-12-02", sources: [], concerts: [] };
    const fakeFetch = vi.fn(async () => response(data));
    await expect(fetchConcerts(fakeFetch)).resolves.toEqual(data);
    expect(fakeFetch).toHaveBeenCalledWith(API_URL, expect.anything());
    expect(API_URL).toBe("/api/concerts");
  });

  it("throws if the server answers 500", async () => {
    await expect(fetchConcerts(async () => response({ error: "x" }, 500))).rejects.toThrow(/500/);
  });

  it("throws if the JSON has no concerts list", async () => {
    await expect(fetchConcerts(async () => response({ sources: [] }))).rejects.toThrow(/concerts/);
  });

  it("throws if the body is not JSON", async () => {
    await expect(fetchConcerts(async () => response("<html>"))).rejects.toThrow();
  });

  it("propagates the network error", async () => {
    await expect(fetchConcerts(async () => { throw new TypeError("no network"); })).rejects.toThrow("no network");
  });

  it("marks a network failure as kind offline", async () => {
    const error = await fetchConcerts(async () => { throw new TypeError("no network"); }).catch((e) => e);
    expect(error.kind).toBe("offline");
  });

  it("marks 500/503, invalid JSON and a missing list as kind server", async () => {
    const e500 = await fetchConcerts(async () => response({}, 500)).catch((e) => e);
    const e503 = await fetchConcerts(async () => response({}, 503)).catch((e) => e);
    const noList = await fetchConcerts(async () => response({ sources: [] })).catch((e) => e);
    const badJson = await fetchConcerts(async () => response("<html>")).catch((e) => e);
    expect([e500.kind, e503.kind, noList.kind, badJson.kind]).toEqual(["server", "server", "server", "server"]);
    expect(e503.status).toBe(503);
  });

  it("marks any failure as offline when the browser says it is offline", async () => {
    Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
    const error = await fetchConcerts(async () => { throw new Error("x"); }).catch((e) => e);
    delete navigator.onLine;
    expect(error.kind).toBe("offline");
  });
});
