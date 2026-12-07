import { describe, expect, it, vi } from "vitest";
import { fetchConcerts } from "../web/src/api.js";

const answer = (body) => ({ ok: true, status: 200, json: async () => body });

describe("fetchConcerts({ bandIds })", () => {
  it("no ids: no request", async () => {
    const fetchFn = vi.fn();
    await fetchConcerts({ bandIds: [] }, fetchFn).catch(() => {});
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("asks only for those bands", async () => {
    const fetchFn = vi.fn(async () => answer({ concerts: [], notFound: ["b"] }));
    const data = await fetchConcerts({ bandIds: ["a", "b"] }, fetchFn);
    expect(fetchFn.mock.calls[0][0]).toBe("/api/concerts?bandIds=a,b");
    expect(data.notFound).toEqual(["b"]);
  });

  it("splits more than 100 ids and merges the answers", async () => {
    const fetchFn = vi.fn(async (url) => answer({ concerts: [{ date: url.includes("s100") ? "2027-01-01" : "2027-02-01" }], notFound: [] }));
    const data = await fetchConcerts({ bandIds: Array.from({ length: 101 }, (_, i) => `s${i}`) }, fetchFn);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(data.concerts.map((c) => c.date)).toEqual(["2027-01-01", "2027-02-01"]);
  });
});
