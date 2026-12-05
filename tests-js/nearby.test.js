import { beforeEach, describe, expect, it, vi } from "vitest";
import { cityOrigin, DEFAULT_RADIUS, getUserPosition, haversineKm, originCities, originOf, RADIUS_OPTIONS, readNear,
  requestPosition, setUserPosition, withinRadius, writeNear } from "../web/src/nearby.js";

const madrid = { lat: 40.4168, lon: -3.7038 };
const toledo = { lat: 39.8628, lon: -4.0273 };
const c = (city, lat, lon) => ({ city, lat, lon });

describe("haversineKm", () => {
  it("is zero for the same point and symmetric", () => {
    expect(haversineKm(madrid, madrid)).toBe(0);
    expect(haversineKm(madrid, toledo)).toBeCloseTo(haversineKm(toledo, madrid), 6);
  });
  it("gives known distances", () => {
    expect(haversineKm(madrid, toledo)).toBeGreaterThan(60);
    expect(haversineKm(madrid, toledo)).toBeLessThan(75);
    const barcelona = { lat: 41.3874, lon: 2.1686 };
    expect(haversineKm(madrid, barcelona)).toBeGreaterThan(490);
    expect(haversineKm(madrid, barcelona)).toBeLessThan(510);
  });
});

describe("withinRadius", () => {
  const list = [c("Madrid", 40.4168, -3.7038), c("Toledo", 39.8628, -4.0273), c("Burgos", 42.3439, -3.697), c("Nowhere", null, null), { city: "X" }];
  it("keeps the concerts inside the radius and drops the ones without coordinates", () => {
    expect(withinRadius(list, madrid, 25).map((x) => x.city)).toEqual(["Madrid"]);
    expect(withinRadius(list, madrid, 100).map((x) => x.city)).toEqual(["Madrid", "Toledo"]);
    expect(withinRadius(list, madrid, 300).map((x) => x.city)).toEqual(["Madrid", "Toledo", "Burgos"]);
  });
  it("includes the exact limit", () => {
    const d = haversineKm(madrid, toledo);
    expect(withinRadius([c("Toledo", toledo.lat, toledo.lon)], madrid, d)).toHaveLength(1);
    expect(withinRadius([c("Toledo", toledo.lat, toledo.lon)], madrid, d - 0.01)).toHaveLength(0);
  });
  it("without origin there is nothing", () => {
    expect(withinRadius(list, null, 100)).toEqual([]);
  });
  it("has the 25/50/100 options", () => {
    expect(RADIUS_OPTIONS).toEqual([25, 50, 100]);
  });
});

describe("origins", () => {
  const list = [c("Toledo", 39.8628, -4.0273), c("Madrid", 40.4168, -3.7038), c("Sin", null, null)];
  it("cityOrigin and originCities", () => {
    expect(cityOrigin(list, "Madrid")).toEqual(madrid);
    expect(cityOrigin(list, "Sin")).toBeNull();
    expect(cityOrigin(list, "Nada")).toBeNull();
    expect(originCities(list)).toEqual(["Madrid", "Toledo"]);
  });
  it("originOf uses the city or the in-memory position", () => {
    expect(originOf({ city: "Madrid", radius: 50 }, list)).toEqual(madrid);
    expect(originOf(null, list)).toBeNull();
    setUserPosition(null);
    expect(originOf({ geo: true, radius: 50 }, list)).toBeNull();
    setUserPosition({ lat: 1.5 + 39, lon: -3 });
    expect(originOf({ geo: true, radius: 50 }, list)).toEqual({ lat: 40.5, lon: -3 });
    setUserPosition(null);
  });
});

describe("URL", () => {
  it("reads near and radius, invalid radius -> default", () => {
    expect(readNear("?near=Madrid&r=25")).toEqual({ city: "Madrid", radius: 25 });
    expect(readNear("?near=Madrid&r=33")).toEqual({ city: "Madrid", radius: DEFAULT_RADIUS });
    expect(readNear("?near=Madrid")).toEqual({ city: "Madrid", radius: 50 });
    expect(readNear("?r=25")).toBeNull();
    expect(readNear("")).toBeNull();
  });
  it("writes only a chosen city, never the geolocation", () => {
    const p = new URLSearchParams();
    writeNear(p, { geo: true, radius: 50 });
    writeNear(p, null);
    expect(p.toString()).toBe("");
    writeNear(p, { city: "Madrid", radius: 100 });
    expect(p.toString()).toBe("near=Madrid&r=100");
  });
});

describe("requestPosition", () => {
  beforeEach(() => setUserPosition(null));
  it("success, denied, timeout and unsupported", () => {
    const ok = vi.fn();
    const err = vi.fn();
    requestPosition({ getCurrentPosition: (s) => s({ coords: { latitude: 40, longitude: -3 } }) }, ok, err);
    expect(ok).toHaveBeenCalledWith({ lat: 40, lon: -3 });
    requestPosition({ getCurrentPosition: (s, e) => e({ code: 1 }) }, ok, err);
    requestPosition({ getCurrentPosition: (s, e) => e({ code: 3 }) }, ok, err);
    requestPosition(undefined, ok, err);
    expect(err.mock.calls.map((x) => x[0])).toEqual(["denied", "timeout", "unsupported"]);
    expect(getUserPosition()).toBeNull(); // only the caller stores it, in memory
  });
});
