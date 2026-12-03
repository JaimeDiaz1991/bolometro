import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("BUILD_INFO", () => {
  it("is empty when the build did not define the constants", async () => {
    vi.resetModules();
    const { BUILD_INFO } = await import("../web/src/build-info.js");
    expect(BUILD_INFO).toEqual({ version: "", date: "" });
  });

  it("takes the values defined by the build", async () => {
    vi.stubGlobal("__APP_VERSION__", "1.2.3");
    vi.stubGlobal("__BUILD_DATE__", "2026-12-03");
    vi.resetModules();
    const { BUILD_INFO } = await import("../web/src/build-info.js");
    expect(BUILD_INFO).toEqual({ version: "1.2.3", date: "2026-12-03" });
  });
});
