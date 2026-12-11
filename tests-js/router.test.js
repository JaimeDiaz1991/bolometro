// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { navigate, parseRoute, startRouter } from "../web/src/router.js";

describe("parseRoute", () => {
  it.each([
    ["/", { name: "home" }],
    ["", { name: "home" }],
    ["/bands/rock-band", { name: "band", slug: "rock-band" }],
    ["/bands/rock-band/", { name: "band", slug: "rock-band" }],
    ["/styles/punk", { name: "style", slug: "punk" }],
    ["/bands/a%20b", { name: "band", slug: "a b" }],
    ["/conciertos/itaca-burgos-2027-02-05", { name: "concert", slug: "itaca-burgos-2027-02-05" }],
    ["/conciertos/x/", { name: "concert", slug: "x" }],
    ["/accesibilidad", { name: "accessibility" }],
    ["/entradas", { name: "sales" }],
    ["/en/entradas", { name: "sales" }],
    ["/entradas/", { name: "sales" }],
    ["/accesibilidad/", { name: "accessibility" }],
  ])("%s", (path, expected) => expect(parseRoute(path)).toEqual(expected));

  it.each(["/bands", "/bands/", "/bands/%E0%A4%A", "/styles//x", "/otra", "/bands/a/b", "/conciertos", "/conciertos/%E0%A4%A", "/conciertos/a/b", "/api/bands/x"])(
    "%s is notfound", (path) => expect(parseRoute(path)).toEqual({ name: "notfound" }));
});

describe("router", () => {
  afterEach(() => { document.body.innerHTML = ""; history.replaceState(null, "", "/"); });

  it("navigate pushes the path and calls the listener", () => {
    const onRoute = vi.fn();
    const stop = startRouter(onRoute);
    navigate("/bands/x");
    expect(location.pathname).toBe("/bands/x");
    expect(onRoute).toHaveBeenLastCalledWith({ name: "band", slug: "x" });
    stop();
  });

  it("intercepts plain clicks on a[data-link] only", () => {
    document.body.innerHTML = `<a id="a" data-link href="/styles/rock">a</a><a id="b" href="/styles/rock">b</a>
      <a id="c" data-link href="https://otro.example/x">c</a><a id="d" data-link target="_blank" href="/bands/y">d</a>`;
    const onRoute = vi.fn();
    const stop = startRouter(onRoute);
    const click = (id, init = {}) => {
      const ev = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ...init });
      document.getElementById(id).dispatchEvent(ev);
      return ev;
    };
    expect(click("a").defaultPrevented).toBe(true);
    expect(location.pathname).toBe("/styles/rock");
    expect(onRoute).toHaveBeenCalledTimes(1);
    for (const id of ["b", "c", "d"]) expect(click(id).defaultPrevented).toBe(false);
    expect(click("a", { ctrlKey: true }).defaultPrevented).toBe(false);
    expect(onRoute).toHaveBeenCalledTimes(1);
    stop();
  });

  it("reacts to popstate", () => {
    const onRoute = vi.fn();
    const stop = startRouter(onRoute);
    history.pushState(null, "", "/styles/pop");
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(onRoute).toHaveBeenLastCalledWith({ name: "style", slug: "pop" });
    stop();
    onRoute.mockClear();
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(onRoute).not.toHaveBeenCalled();
  });
});

describe("favorites route", () => {
  it("matches /favorites with or without trailing slash", () => {
    expect(parseRoute("/favorites")).toEqual({ name: "favorites" });
    expect(parseRoute("/favorites/")).toEqual({ name: "favorites" });
  });
  it("does not match subpaths", () => {
    expect(parseRoute("/favorites/x")).toEqual({ name: "notfound" });
  });
});

describe("privacy route", () => {
  it("/privacidad and the trailing slash", async () => {
    const { parseRoute } = await import("../web/src/router.js");
    expect(parseRoute("/privacidad")).toEqual({ name: "privacy" });
    expect(parseRoute("/privacidad/")).toEqual({ name: "privacy" });
  });
});

describe("parseRoute with the /en prefix (BOLO-72)", () => {
  it.each([
    ["/en", { name: "home" }],
    ["/en/", { name: "home" }],
    ["/en/bands/rock-band", { name: "band", slug: "rock-band" }],
    ["/en/styles/punk/", { name: "style", slug: "punk" }],
    ["/en/conciertos/x", { name: "concert", slug: "x" }],
    ["/en/accesibilidad", { name: "accessibility" }],
    ["/en/privacidad", { name: "privacy" }],
    ["/en/favorites", { name: "favorites" }],
    ["/en/metrics", { name: "metrics" }],
  ])("%s", (path, expected) => expect(parseRoute(path)).toEqual(expected));

  it.each(["/english", "/en/otra", "/en/en", "/en/api/bands"])("%s is notfound", (path) =>
    expect(parseRoute(path)).toEqual({ name: "notfound" }));
});
