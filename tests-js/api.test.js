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
});
