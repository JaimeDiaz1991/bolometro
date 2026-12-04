import { describe, expect, it, vi } from "vitest";
import { API_URL, fetchBand, fetchBands, fetchConcerts, fetchStyles } from "../web/src/api.js";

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

describe("multi-band API", () => {
  it("fetchConcerts builds the query from band and style", async () => {
    const f = vi.fn(async () => response({ concerts: [] }));
    await fetchConcerts(f);
    expect(f.mock.calls[0][0]).toBe("/api/concerts");
    await fetchConcerts({ style: "pu nk", band: "x" }, f);
    expect(f.mock.calls[1][0]).toBe("/api/concerts?band=x&style=pu+nk");
  });

  it("fetchBand and fetchStyles call their endpoints", async () => {
    const f = vi.fn(async () => response({ concerts: [], styles: [], slug: "a b" }));
    await fetchBand("a b", f);
    expect(f.mock.calls[0][0]).toBe("/api/bands/a%20b");
    await fetchStyles(f);
    expect(f.mock.calls[1][0]).toBe("/api/styles");
  });

  it("fetchBands returns the list", async () => {
    await expect(fetchBands(async () => response({ bands: [{ slug: "a" }] }))).resolves.toEqual({ bands: [{ slug: "a" }] });
  });

  it("a 404 is kind notfound", async () => {
    await expect(fetchBand("x", async () => response({ error: "Not found" }, 404))).rejects.toMatchObject({ kind: "notfound", status: 404 });
  });
});

describe("favorites by id list", () => {
  const slugs = (n) => Array.from({ length: n }, (_, i) => `b${i}`);
  it("fetchBands({ ids }) builds ?ids= and keeps the old signature", async () => {
    const f = vi.fn(async () => response({ bands: [], notFound: ["x"] }));
    await expect(fetchBands({ ids: ["a", "b-c"] }, f)).resolves.toEqual({ bands: [], notFound: ["x"] });
    expect(f.mock.calls[0][0]).toBe("/api/bands?ids=a,b-c");
    await fetchBands(f);
    expect(f.mock.calls[1][0]).toBe("/api/bands");
  });
  it("empty ids/bandIds do not fetch", async () => {
    const f = vi.fn();
    await expect(fetchBands({ ids: [] }, f)).resolves.toEqual({ bands: [], notFound: [] });
    await expect(fetchConcerts({ bandIds: [] }, f)).resolves.toEqual({ concerts: [], notFound: [] });
    expect(f).not.toHaveBeenCalled();
  });
  it("fetchConcerts({ bandIds, style }) builds the query", async () => {
    const f = vi.fn(async () => response({ concerts: [] }));
    await fetchConcerts({ style: "punk", bandIds: ["a", "b"] }, f);
    expect(f.mock.calls[0][0]).toBe("/api/concerts?style=punk&bandIds=a,b");
  });
  it("splits more than 100 slugs into 2 requests and merges", async () => {
    const f = vi.fn(async (url) => response(url.includes("b100")
      ? { concerts: [{ date: "2099-01-01" }], notFound: ["n2"] }
      : { concerts: [{ date: "2099-02-01" }], notFound: ["n1"] }));
    const data = await fetchConcerts({ bandIds: slugs(101) }, f);
    expect(f).toHaveBeenCalledTimes(2);
    expect(data.concerts.map((c) => c.date)).toEqual(["2099-01-01", "2099-02-01"]);
    expect(data.notFound.sort()).toEqual(["n1", "n2"]);
    const bands = await fetchBands({ ids: slugs(150) }, async () => response({ bands: [{ slug: "x" }], notFound: [] }));
    expect(bands.bands).toHaveLength(2);
  });
  it("propagates offline and server errors", async () => {
    const off = await fetchBands({ ids: ["a"] }, async () => { throw new TypeError("x"); }).catch((e) => e);
    expect(off.kind).toBe("offline");
    const srv = await fetchConcerts({ bandIds: ["a"] }, async () => response({}, 500)).catch((e) => e);
    expect(srv.kind).toBe("server");
  });
});
