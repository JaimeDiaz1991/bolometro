// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_WAIT_MS, withTransition } from "../web/src/view-transition.js";

const names = () => [...document.querySelectorAll("*")].filter((n) => n.style.viewTransitionName).map((n) => `${n.className}:${n.style.viewTransitionName}`);

// Simula startViewTransition: ejecuta el callback y resuelve las promesas (o las rechaza si `fail`)
function mockSupport({ fail = false } = {}) {
  document.startViewTransition = vi.fn((cb) => {
    const done = Promise.resolve().then(cb);
    const rejected = fail ? Promise.reject(new DOMException("skipped", "AbortError")) : null;
    return { updateCallbackDone: fail ? rejected : done, ready: fail ? Promise.reject(new DOMException("x", "AbortError")) : done, finished: fail ? Promise.reject(new DOMException("x", "AbortError")) : done };
  });
}

function page(path = "/") {
  history.pushState(null, "", path);
  document.body.innerHTML = `<main><ul>
    <li id="a"><time class="date-block"></time><span class="band"><a href="/bands/a" id="la">A</a></span></li>
    <li id="b"><time class="date-block"></time><span class="band"><a href="/bands/b" id="lb">B</a></span></li></ul></main>`;
}

beforeEach(() => { delete document.startViewTransition; window.matchMedia = () => ({ matches: false }); page(); });
afterEach(() => { delete document.startViewTransition; vi.useRealTimers(); });

describe("withTransition", () => {
  it("sin startViewTransition ejecuta update tal cual", async () => {
    const update = vi.fn(() => "ok");
    expect(await withTransition(update, { from: document.getElementById("la") })).toBe("ok");
    expect(update).toHaveBeenCalledTimes(1);
    expect(names()).toEqual([]);
  });

  it("con reduced-motion no hay transicion", async () => {
    mockSupport();
    window.matchMedia = () => ({ matches: true });
    const update = vi.fn();
    await withTransition(update, { from: document.getElementById("la") });
    expect(update).toHaveBeenCalledTimes(1);
    expect(document.startViewTransition).not.toHaveBeenCalled();
  });

  it("nombres solo en la tarjeta pulsada (en el enlace del grupo), sin duplicados, y limpiados", async () => {
    mockSupport();
    let during;
    // startViewTransition captura el estado viejo antes de ejecutar el callback
    document.startViewTransition = vi.fn((cb) => { during = names(); const d = Promise.resolve().then(cb); return { ready: d, updateCallbackDone: d, finished: d }; });
    await withTransition(() => {}, { from: document.getElementById("lb") });
    expect(during.sort()).toEqual([":concert-band", "date-block:concert-date"]);
    expect(document.querySelector("#b .band a").style.viewTransitionName).toBe("");
    expect(names()).toEqual([]);
  });

  it("el nombre del grupo va en el enlace, no en el span", async () => {
    let on;
    document.startViewTransition = vi.fn((cb) => { on = document.querySelector("#a .band a").style.viewTransitionName; const d = Promise.resolve().then(cb); return { ready: d, updateCallbackDone: d, finished: d }; });
    await withTransition(() => {}, { from: document.getElementById("la") });
    expect(on).toBe("concert-band");
    expect(document.querySelector("#a .band").style.viewTransitionName).toBe("");
  });

  it("nombres del destino solo en /conciertos/ y nunca duplicados", async () => {
    mockSupport();
    const seen = [];
    await withTransition(() => { page("/conciertos/x"); }, { from: document.getElementById("la"), onUpdated: () => seen.push(names()) });
    expect(seen[0]).toHaveLength(2);
    expect(new Set(seen[0].map((n) => n.split(":")[1])).size).toBe(2);
    expect(names()).toEqual([]); // limpiados al terminar

    page("/");
    const seen2 = [];
    await withTransition(() => { page("/bands/a"); }, { from: document.getElementById("la"), onUpdated: () => seen2.push(names()) });
    expect(seen2[0]).toEqual([]);
  });

  it("limpia nombres si update falla y propaga el error solo a quien espera", async () => {
    mockSupport();
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    await expect(withTransition(() => { throw new Error("boom"); }, { from: document.getElementById("la") })).rejects.toThrow("boom");
    expect(names()).toEqual([]);
    await new Promise((r) => setTimeout(r, 10));
    process.off("unhandledRejection", unhandled);
    expect(unhandled).not.toHaveBeenCalled();
  });

  it("limpia nombres al superar MAX_WAIT_MS", async () => {
    mockSupport();
    vi.useFakeTimers();
    let release;
    const slow = new Promise((r) => { release = r; });
    const p = withTransition(() => slow, { from: document.getElementById("la") });
    await vi.advanceTimersByTimeAsync(MAX_WAIT_MS + 10);
    release();
    await p;
    expect(names()).toEqual([]);
  });

  it("absorbe rechazos de la transicion (AbortError) y ejecuta update una vez", async () => {
    mockSupport({ fail: true });
    const update = vi.fn();
    await expect(withTransition(update, { from: document.getElementById("la") })).resolves.toBeUndefined();
    expect(update).toHaveBeenCalledTimes(1);
    expect(names()).toEqual([]);
  });

  it("si startViewTransition lanza de forma sincrona, update corre una sola vez", async () => {
    document.startViewTransition = vi.fn(() => { throw new Error("sync"); });
    const update = vi.fn();
    await withTransition(update, { from: document.getElementById("la") });
    expect(update).toHaveBeenCalledTimes(1);
    expect(names()).toEqual([]);
  });

  it("sin `from` no se ponen nombres", async () => {
    mockSupport();
    let during;
    await withTransition(() => { during = names(); });
    expect(during).toEqual([]);
  });
});
