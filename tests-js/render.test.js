// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderError, renderList, renderLoading } from "../web/src/render.js";
import { loadAndRender } from "../web/src/app.js";
import { MESSAGES } from "../web/src/messages.js";

function viewModel(changes = {}) {
  return {
    updated: "2026-12-02",
    sources: [{ url: "https://ejemplo.org/agenda", text: "ejemplo.org/agenda" }],
    concerts: [
      { date: "2027-01-15", when: "vie, 15 ene 2027 · 21:00", city: "Bilbao", venue: "Stage Live",
        tickets: "https://entradas.example/x" },
      { date: "2027-01-16", when: "sáb, 16 ene 2027", city: "Madrid", venue: "Sala Mon", tickets: null },
    ],
    ...changes,
  };
}

let container;
beforeEach(() => {
  document.body.innerHTML = "";
  container = document.createElement("div");
  document.body.append(container);
});

describe("renderList", () => {
  it("pinta un <li class=concert data-date> con <time datetime> por concierto", () => {
    renderList(container, viewModel());
    const items = container.querySelectorAll("ul#concerts.concerts > li.concert");
    expect(items).toHaveLength(2);
    expect(items[0].dataset.date).toBe("2027-01-15");
    const time = items[0].querySelector("time");
    expect(time.getAttribute("datetime")).toBe("2027-01-15");
    expect(time.textContent).toBe("vie, 15 ene 2027 · 21:00");
    expect(items[0].querySelector(".place strong").textContent).toBe("Bilbao");
    expect(items[0].querySelector(".place").textContent).toBe("Bilbao · Stage Live");
  });

  it("el texto malicioso aparece como texto, no como elementos", () => {
    renderList(container, viewModel({
      concerts: [{ date: "2027-01-15", when: "<img src=x onerror=alert(1)>", city: "<script>x</script>",
        venue: "<b>Sala</b>", tickets: null }],
    }));
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("b")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector(".place strong").textContent).toBe("<script>x</script>");
  });

  it("un solo enlace «Entradas» con rel y target correctos", () => {
    renderList(container, viewModel());
    const links = container.querySelectorAll("a.tickets");
    expect(links).toHaveLength(1);
    expect(links[0].textContent).toBe("Entradas");
    expect(links[0].getAttribute("href")).toBe("https://entradas.example/x");
    expect(links[0].getAttribute("rel")).toBe("noopener noreferrer");
    expect(links[0].getAttribute("target")).toBe("_blank");
  });

  it("con conciertos, el mensaje de vacío está oculto", () => {
    renderList(container, viewModel());
    expect(container.querySelector("#no-concerts").hidden).toBe(true);
  });

  it("lista vacía: #no-concerts visible y sin items", () => {
    renderList(container, viewModel({ concerts: [] }));
    const empty = container.querySelector("#no-concerts.empty");
    expect(empty.hidden).toBe(false);
    expect(empty.textContent).toBe("No hay conciertos anunciados.");
    expect(container.querySelectorAll("li")).toHaveLength(0);
  });

  it("pie con «Fuentes:» y enlaces seguros, y «Última actualización»", () => {
    renderList(container, viewModel({
      sources: [{ url: "https://a.org/x", text: "a.org/x" }, { url: "https://b.org", text: "b.org" }],
    }));
    const footer = container.querySelector("footer.sources");
    expect(footer.textContent).toContain("Fuentes: a.org/x, b.org");
    const links = footer.querySelectorAll("a");
    expect([...links].map((a) => a.getAttribute("href"))).toEqual(["https://a.org/x", "https://b.org"]);
    for (const a of links) {
      expect(a.getAttribute("rel")).toBe("noopener noreferrer");
      expect(a.getAttribute("target")).toBe("_blank");
    }
    expect(footer.textContent).toContain("Última actualización: 2026-12-02");
  });

  it("sin fuentes no pinta la línea de «Fuentes:» pero sí la actualización", () => {
    renderList(container, viewModel({ sources: [] }));
    const footer = container.querySelector("footer.sources");
    expect(footer.textContent).not.toContain("Fuentes:");
    expect(footer.textContent).toContain("Última actualización: 2026-12-02");
  });

  it("sustituye el contenido anterior del contenedor", () => {
    renderLoading(container);
    renderList(container, viewModel());
    expect(container.textContent).not.toContain(MESSAGES.es.loading);
  });
});

describe("estados de carga y error", () => {
  it("renderLoading muestra el texto del catálogo", () => {
    renderLoading(container);
    expect(container.querySelector(".status").textContent).toBe(MESSAGES.es.loading);
  });

  it("renderError muestra el mensaje y un botón «Reintentar» que llama al callback", () => {
    const onRetry = vi.fn();
    renderError(container, onRetry);
    expect(container.textContent).toContain(MESSAGES.es.error);
    const button = container.querySelector("button.retry");
    expect(button.textContent).toBe("Reintentar");
    expect(button.getAttribute("type")).toBe("button");
    button.click();
    expect(onRetry).toHaveBeenCalledOnce();
  });
});

describe("loadAndRender", () => {
  const DATA = {
    updated_on: "2026-12-02", sources: [],
    concerts: [{ date: "2027-01-15", time: null, city: "Bilbao", venue: "R", ticket_url: null,
      source: "https://ejemplo.org" }],
  };

  it("marca aria-busy mientras carga y pinta el listado al terminar", async () => {
    let resolve;
    const fetcher = vi.fn(() => new Promise((r) => { resolve = r; }));
    const pending = loadAndRender(container, fetcher);
    expect(container.getAttribute("aria-busy")).toBe("true");
    expect(container.textContent).toContain(MESSAGES.es.loading);
    resolve(DATA);
    await pending;
    expect(container.getAttribute("aria-busy")).toBe("false");
    expect(container.querySelectorAll("li.concert")).toHaveLength(1);
  });

  it("si falla, muestra error y «Reintentar» vuelve a llamar a la API", async () => {
    const fetcher = vi.fn()
      .mockRejectedValueOnce(new Error("500"))
      .mockResolvedValueOnce(DATA);
    await loadAndRender(container, fetcher);
    expect(container.getAttribute("aria-busy")).toBe("false");
    expect(container.textContent).toContain(MESSAGES.es.error);
    container.querySelector("button.retry").click();
    await vi.waitFor(() => expect(container.querySelectorAll("li.concert")).toHaveLength(1));
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("tras «Reintentar» con éxito, el foco queda en el contenedor (tabindex=-1)", async () => {
    const fetcher = vi.fn()
      .mockRejectedValueOnce(new Error("500"))
      .mockResolvedValueOnce(DATA);
    await loadAndRender(container, fetcher);
    const button = container.querySelector("button.retry");
    button.focus();
    button.click();
    await vi.waitFor(() => expect(container.querySelectorAll("li.concert")).toHaveLength(1));
    expect(container.getAttribute("tabindex")).toBe("-1");
    expect(document.activeElement).toBe(container);
  });

  it("si el reintento vuelve a fallar, el foco también queda en el contenedor", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetcher = vi.fn()
      .mockRejectedValueOnce(new Error("500"))
      .mockRejectedValueOnce(new Error("503"));
    await loadAndRender(container, fetcher);
    container.querySelector("button.retry").click();
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(container.getAttribute("aria-busy")).toBe("false"));
    expect(container.querySelector("button.retry")).not.toBeNull();
    expect(document.activeElement).toBe(container);
    expect(document.activeElement).not.toBe(document.body);
    quiet.mockRestore();
  });

  it("en la carga inicial no mueve el foco", async () => {
    const other = document.createElement("button");
    document.body.append(other);
    other.focus();
    await loadAndRender(container, vi.fn().mockResolvedValue(DATA));
    expect(document.activeElement).toBe(other);
  });
});

describe("render.js", () => {
  // Ruta con node:path: en happy-dom, el URL global es el del DOM
  const path = join(dirname(fileURLToPath(import.meta.url)), "..", "web", "src", "render.js");
  const source = readFileSync(path, "utf-8");

  it("no contiene ninguna cadena de UI literal del catálogo", () => {
    for (const text of Object.values(MESSAGES.es)) {
      const fixed = text.split("{")[0].trim();
      expect(source, `«${fixed}» debería salir de t()`).not.toContain(fixed);
    }
  });

  it("no usa innerHTML", () => {
    expect(source).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML/);
  });
});
