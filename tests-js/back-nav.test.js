// @vitest-environment happy-dom
// BOLO-153: come back from a concert page without losing the place
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { navigate, originOf, restoreFrom, startRouter } from "../web/src/router.js";

let stop;
beforeEach(() => { history.replaceState(null, "", "/?ciudad=Madrid"); });
afterEach(() => { stop?.(); stop = null; });

describe("originOf / restoreFrom", () => {
  it("only accepts internal paths", () => {
    expect(originOf({ origin: "/?ciudad=Madrid" })).toBe("/?ciudad=Madrid");
    for (const bad of ["//evil.com", "javascript:alert(1)", "https://x.com", 5, null, "/\\evil.com"]) expect(originOf({ origin: bad })).toBe("/");
    expect(originOf(null)).toBe("/");
  });
  it("restoreFrom is null without state", () => {
    expect(restoreFrom(null)).toBeNull();
    expect(restoreFrom({ origin: "/" })).toBeNull();
    expect(restoreFrom({ scrollY: 420, focusId: "a" })).toEqual({ scrollY: 420, focusId: "a" });
  });
});

describe("router", () => {
  it("navigate saves where we come from", async () => {
    await navigate("/conciertos/x");
    expect(history.state.origin).toBe("/?ciudad=Madrid");
  });
  it("startRouter sets manual scroll restoration and saves scroll and row on click", () => {
    document.body.innerHTML = '<ul><li class="concert" id="fila-1"><a data-link href="/conciertos/x">Ficha</a></li></ul>';
    stop = startRouter(() => {});
    expect(history.scrollRestoration).toBe("manual");
    Object.defineProperty(window, "scrollY", { value: 321, configurable: true });
    const replace = vi.spyOn(history, "replaceState");
    document.querySelector("a").dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
    expect(replace).toHaveBeenCalledWith(expect.objectContaining({ scrollY: 321, focusId: "fila-1" }), "");
    expect(location.pathname).toBe("/conciertos/x");
    replace.mockRestore();
  });
  it("popstate passes the saved place to the listener", () => {
    const seen = [];
    stop = startRouter((route, extra) => seen.push([route.name, extra]));
    history.replaceState({ scrollY: 99, focusId: "f" }, "");
    window.dispatchEvent(new window.PopStateEvent("popstate"));
    expect(seen[0]).toEqual(["home", { restore: { scrollY: 99, focusId: "f" } }]);
  });
});
