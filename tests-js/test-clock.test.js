// BOLO-233: fixed "now" of the e2e (worker/test-clock.js) and its wiring in the Worker's fetch.
import { describe, expect, it, vi } from "vitest";
import worker, { handle } from "../worker/index.js";
import { fixedNow } from "../worker/test-clock.js";
import { createRepository } from "../worker/repository.js";

const LOCAL = "http://localhost:8788/api/concerts";
const PROD = "https://bolometro.agentes-lab.workers.dev/api/concerts";
const VALUE = "2026-12-10T08:00:00Z";
const env = (extra = {}) => ({ ASSETS: { fetch: vi.fn(async () => new Response("asset")) }, ...extra });

const concert = (date) => ({ date, time: "21:00", city: "Madrid", venue: "Sala", ticket_url: "https://t.example/x", source: "https://s.example/x", checked_on: "2026-12-01" });
const repository = createRepository({
  bands: [{ slug: "grupo", name: "Grupo", updated_on: "2026-12-01", sources: ["https://s.example"], concerts: [concert("2026-12-09"), concert("2026-12-10"), concert("2027-01-02")] }],
  styles: [],
});

describe("fixedNow", () => {
  it("returns the Date with a valid E2E_NOW on localhost and 127.0.0.1", () => {
    expect(fixedNow({ E2E_NOW: VALUE }, LOCAL)?.toISOString()).toBe("2026-12-10T08:00:00.000Z");
    expect(fixedNow({ E2E_NOW: VALUE }, "http://127.0.0.1:8788/")?.toISOString()).toBe("2026-12-10T08:00:00.000Z");
  });

  it("returns undefined without the variable, with a bad format or on a production host", () => {
    expect(fixedNow({}, LOCAL)).toBeUndefined();
    expect(fixedNow(undefined, LOCAL)).toBeUndefined();
    for (const bad of ["2026-12-10", "foo", "2026-13-40T00:00:00Z", "2026-02-30T00:00:00Z", "2026-12-10T08:00:00.000Z", "2026-12-10T08:00:00+01:00", 1]) {
      expect(fixedNow({ E2E_NOW: bad }, LOCAL), String(bad)).toBeUndefined();
    }
    expect(fixedNow({ E2E_NOW: VALUE }, PROD)).toBeUndefined();
    expect(fixedNow({ E2E_NOW: VALUE }, "https://localhost.evil.example/")).toBeUndefined();
    expect(fixedNow({ E2E_NOW: VALUE }, "not a url")).toBeUndefined();
  });
});

describe("Worker with E2E_NOW", () => {
  it("handle with the fixed now filters /api/concerts by that day", async () => {
    const e = env({ E2E_NOW: VALUE });
    const res = await handle(new Request(LOCAL), e, { now: fixedNow(e, LOCAL), repository });
    const body = await res.json();
    expect(body.today).toBe("2026-12-10");
    expect(body.concerts.map((c) => c.date)).toEqual(["2026-12-10", "2027-01-02"]);
  });

  it("the default fetch uses E2E_NOW only on a local host", async () => {
    const local = await (await worker.fetch(new Request(LOCAL), env({ E2E_NOW: VALUE }))).json();
    expect(local.today).toBe("2026-12-10");
    const prod = await (await worker.fetch(new Request(PROD), env({ E2E_NOW: VALUE }))).json();
    expect(prod.today).not.toBe("2026-12-10");
  });

  it("without E2E_NOW the ETag and Cache-Control are those of handle(request, env) with the same now", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-18T10:00:00Z"), toFake: ["Date"] });
    try {
      const viaFetch = await worker.fetch(new Request(PROD), env());
      const direct = await handle(new Request(PROD), env(), { now: new Date() });
      expect(viaFetch.headers.get("etag")).toBe(direct.headers.get("etag"));
      expect(viaFetch.headers.get("cache-control")).toBe(direct.headers.get("cache-control"));
      expect((await viaFetch.json()).today).toBe("2026-12-18");
    } finally {
      vi.useRealTimers();
    }
  });
});

// BOLO-233 "time travel": with E2E_NOW on localhost the Worker's answers do not depend on the system date.
// It stands in for running the e2e under faketime, which is not available on macOS (see the e2e-time-travel job).
describe("Worker with E2E_NOW and the system date moved forward", () => {
  const HTML = '<!doctype html><html lang="es"><head><title>x</title></head><body><div id="listing"></div></body></html>';
  const htmlEnv = () => ({ E2E_NOW: VALUE, ASSETS: { fetch: vi.fn(async () => new Response(HTML, { headers: { "content-type": "text/html" } })) } });
  const PATHS = ["/api/concerts", "/api/styles", "/api/bands?ids=x", "/sitemap.xml", "/", "/en"];
  const snapshot = async () => Promise.all(PATHS.map(async (path) => {
    const res = await worker.fetch(new Request(`http://localhost:8788${path}`), htmlEnv());
    return { path, status: res.status, etag: res.headers.get("etag"), cache: res.headers.get("cache-control"), body: await res.text() };
  }));

  it("same status, ETag, Cache-Control and body after +1, +30 and +365 days", async () => {
    const base = Date.parse("2026-12-18T10:00:00Z");
    vi.useFakeTimers({ now: base, toFake: ["Date"] });
    try {
      const reference = await snapshot();
      expect(reference.map((r) => r.status)).toEqual(PATHS.map(() => 200));
      expect(reference.find((r) => r.path === "/").body).toContain('class="concert');
      for (const days of [1, 30, 365]) {
        vi.setSystemTime(base + days * 86_400_000);
        expect(await snapshot(), `+${days} days`).toEqual(reference);
      }
      // Control: without E2E_NOW the answer does change with the date (the test would catch a broken wiring)
      const real = async () => (await (await worker.fetch(new Request(PROD), env())).json()).today;
      vi.setSystemTime(base);
      const before = await real();
      vi.setSystemTime(base + 365 * 86_400_000);
      expect(await real()).not.toBe(before);
    } finally {
      vi.useRealTimers();
    }
  });
});
