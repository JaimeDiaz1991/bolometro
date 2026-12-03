// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { track } from "../web/src/analytics.js";

afterEach(() => { delete window.bolometroAnalytics; });

describe("analytics", () => {
  it("emits a DOM event with the name and the source, never a slug", () => {
    const fn = vi.fn();
    document.addEventListener("bolometro:analytics", (e) => fn(e.detail), { once: true });
    track("favorite_add", { source: "band", slug: "secret-band" });
    expect(fn).toHaveBeenCalledWith({ name: "favorite_add", source: "band" });
  });

  it("ignores unknown event names", () => {
    const fn = vi.fn();
    document.addEventListener("bolometro:analytics", fn, { once: true });
    track("something_else");
    expect(fn).not.toHaveBeenCalled();
    document.dispatchEvent(new Event("bolometro:analytics"));
  });

  it("calls the optional hook and survives one that throws", () => {
    window.bolometroAnalytics = vi.fn(() => { throw new Error("boom"); });
    expect(() => track("favorites_view")).not.toThrow();
    expect(window.bolometroAnalytics).toHaveBeenCalledWith({ name: "favorites_view" });
  });
});
