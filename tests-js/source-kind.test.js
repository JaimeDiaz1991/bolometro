import { describe, expect, it } from "vitest";
import { sourceHost, sourceKind } from "../web/src/source-kind.js";

describe("sourceHost", () => {
  it("strips www. and returns the host", () => {
    expect(sourceHost("https://www.laganzua.net/x")).toBe("laganzua.net");
    expect(sourceHost("https://itacaband.com/")).toBe("itacaband.com");
  });
  it("https only: http, javascript, null and junk give null", () => {
    for (const v of ["http://laganzua.net", "javascript:alert(1)", null, undefined, "", "no es url", 5]) expect(sourceHost(v)).toBeNull();
  });
});

describe("sourceKind", () => {
  it("listed aggregators, with or without www, and subdomains", () => {
    expect(sourceKind("https://laganzua.net/a")).toBe("aggregator");
    expect(sourceKind("https://www.laganzua.net/a")).toBe("aggregator");
    expect(sourceKind("https://m.conciertos.club/a")).toBe("aggregator");
    expect(sourceKind("https://dodmagazine.es/a")).toBe("aggregator");
  });
  it("does not confuse similar domains", () => {
    expect(sourceKind("https://notlaganzua.net/a")).toBe("official");
  });
  it("band site or ticket seller: direct", () => {
    expect(sourceKind("https://itacaband.com/gira")).toBe("official");
    expect(sourceKind("https://woutick.es/x")).toBe("official");
  });
  it("aggregator stays aggregator even with the same host as ticket_url", () => {
    expect(sourceKind("https://laganzua.net/a", "https://laganzua.net/b")).toBe("aggregator");
  });
  it("invalid URL: null", () => {
    expect(sourceKind("http://laganzua.net")).toBeNull();
    expect(sourceKind(null)).toBeNull();
    expect(sourceKind("javascript:alert(1)")).toBeNull();
  });
});
