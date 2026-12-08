// @vitest-environment happy-dom
// BOLO-97: RUM client. Without consent nothing is loaded or sent; the payload passes validateVital.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CONSENT_KEY, setConsent } from "../web/src/consent.js";
import { deviceClass, normalizeRoute, startVitals, toPayload, VITALS_URL, _resetVitalsForTests } from "../web/src/vitals.js";
import { validateVital } from "../worker/vitals.js";

beforeEach(() => {
  localStorage.clear();
  _resetVitalsForTests();
  vi.restoreAllMocks();
});

const grant = () => setConsent("granted");

// Fake web-vitals: keeps the callbacks to fire them by hand
function fakeLib() {
  const cbs = {};
  return { cbs, lib: { onLCP: (f) => { cbs.LCP = f; }, onINP: (f) => { cbs.INP = f; }, onCLS: (f) => { cbs.CLS = f; } } };
}

describe("normalizeRoute", () => {
  it.each([
    ["/", "/"], ["/en", "/"], ["/en/", "/"], ["/bands/alfa", "/bands/:slug"], ["/en/bands/alfa/", "/bands/:slug"],
    ["/styles/jazz", "/styles/:slug"], ["/conciertos/x-2026", "/conciertos/:slug"], ["/favorites", "/favorites"],
    ["/metrics", "/metrics"], ["/accesibilidad", "/accesibilidad"], ["/privacidad", "/privacidad"], ["/otra", "other"], ["/bands", "other"],
  ])("%s -> %s", (path, route) => expect(normalizeRoute(path)).toBe(route));
});

describe("deviceClass", () => {
  it("uses matchMedia, not the user agent", () => {
    window.matchMedia = () => ({ matches: true });
    expect(deviceClass()).toBe("mobile");
    window.matchMedia = () => ({ matches: false });
    expect(deviceClass()).toBe("desktop");
  });
});

describe("toPayload", () => {
  it("LCP: reduces attribution to phase and element type, no selectors or URLs", () => {
    const metric = {
      name: "LCP", value: 2100.4, rating: "good", navigationType: "navigate",
      attribution: { target: "div > img.hero", url: "https://x/y.jpg", timeToFirstByte: 100, resourceLoadDelay: 900, resourceLoadDuration: 300, elementRenderDelay: 50, lcpEntry: { element: { tagName: "IMG" } } },
    };
    const p = toPayload(metric, "/bands/alfa", "mobile");
    expect(p).toEqual({ name: "LCP", value: 2100.4, rating: "good", route: "/bands/:slug", device: "mobile", nav: "navigate", attr: { phase: "load-delay", element: "img" } });
    expect(JSON.stringify(p)).not.toMatch(/hero|jpg|alfa/);
    expect(validateVital(p).error).toBeUndefined();
  });
  it("INP: longest phase; CLS: no attribution; bfcache is omitted", () => {
    const inp = toPayload({ name: "INP", value: 250, rating: "needs-improvement", navigationType: "back-forward-cache", attribution: { inputDelay: 10, processingDuration: 200, presentationDelay: 40 } }, "/", "desktop");
    expect(inp.attr).toEqual({ phase: "processing" });
    expect(inp.nav).toBeUndefined();
    const cls = toPayload({ name: "CLS", value: 0.07, rating: "good", navigationType: "back-forward", attribution: { largestShiftTarget: "#a" } }, "/en/favorites", "desktop");
    expect(cls).toEqual({ name: "CLS", value: 0.07, rating: "good", route: "/favorites", device: "desktop", nav: "back-forward" });
    expect(validateVital(inp).error).toBeUndefined();
  });
  it("returns null for an unknown metric", () => expect(toPayload({ name: "FID", value: 1, rating: "good" }, "/", "mobile")).toBeNull());
});

describe("startVitals", () => {
  it("without consent it neither imports the library nor sends", async () => {
    const load = vi.fn();
    const send = vi.fn();
    expect(await startVitals({ load, send })).toBe(false);
    expect(load).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });
  it("with consent it registers the three metrics and sends each report once", async () => {
    grant();
    const { cbs, lib } = fakeLib();
    const send = vi.fn();
    expect(await startVitals({ load: async () => lib, send, pathname: "/bands/alfa", device: "mobile" })).toBe(true);
    expect(Object.keys(cbs).sort()).toEqual(["CLS", "INP", "LCP"]);
    cbs.CLS({ name: "CLS", value: 0.02, rating: "good", navigationType: "navigate" });
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ name: "CLS", route: "/bands/:slug", device: "mobile" }));
    // second call: not registered twice
    expect(await startVitals({ load: async () => lib, send })).toBe(false);
  });
  it("attributes the metric to the entry route, even after navigating inside the app", async () => {
    setConsent("granted");
    const entry = normalizeRoute(location.pathname);
    let report;
    const send = vi.fn();
    history.pushState({}, "", "/conciertos/otro");
    await startVitals({ load: async () => ({ onLCP: () => {}, onINP: () => {}, onCLS: (fn) => (report = fn) }), send, device: "mobile" });
    report({ name: "CLS", value: 0.01, rating: "good" });
    expect(send.mock.calls[0][0].route).toBe(entry);
    expect(entry).not.toBe("/conciertos/:slug");
    history.pushState({}, "", "/");
  });

  it("consent accepted before vitals existed (no version) does not measure", async () => {
    localStorage.setItem(CONSENT_KEY, "granted");
    const load = vi.fn();
    expect(await startVitals({ load, send: vi.fn() })).toBe(false);
    expect(load).not.toHaveBeenCalled();
  });
  it("if consent is withdrawn before reporting, nothing is sent", async () => {
    grant();
    const { cbs, lib } = fakeLib();
    const send = vi.fn();
    await startVitals({ load: async () => lib, send });
    localStorage.setItem(CONSENT_KEY, "denied");
    cbs.LCP({ name: "LCP", value: 1000, rating: "good" });
    expect(send).not.toHaveBeenCalled();
  });
  it("a failure to load or send does not break the page", async () => {
    grant();
    expect(await startVitals({ load: async () => { throw new Error("network"); } })).toBe(false);
    _resetVitalsForTests();
    const { cbs, lib } = fakeLib();
    await startVitals({ load: async () => lib, send: () => { throw new Error("x"); } });
    expect(() => cbs.LCP({ name: "LCP", value: 1, rating: "good" })).not.toThrow();
  });
  it("the default sender uses fetch keepalive without credentials", async () => {
    grant();
    const fetchSpy = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchSpy);
    Object.defineProperty(navigator, "sendBeacon", { value: undefined, configurable: true });
    const { cbs, lib } = fakeLib();
    await startVitals({ load: async () => lib });
    cbs.LCP({ name: "LCP", value: 1000, rating: "good", navigationType: "navigate" });
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe(VITALS_URL);
    expect(init).toMatchObject({ method: "POST", keepalive: true, credentials: "omit" });
    vi.unstubAllGlobals();
  });
});
