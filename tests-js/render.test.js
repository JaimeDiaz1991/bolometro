// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { pintarCargando, pintarError, pintarListado } from "../web/src/render.js";
import { cargarYPintar } from "../web/src/app.js";
import { MENSAJES } from "../web/src/mensajes.js";

function vista(cambios = {}) {
  return {
    actualizado: "2026-12-02",
    fuentes: [{ url: "https://ejemplo.org/agenda", texto: "ejemplo.org/agenda" }],
    conciertos: [
      { fecha: "2027-01-15", cuando: "vie, 15 ene 2027 · 21:00", ciudad: "Bilbao", recinto: "Stage Live",
        entradas: "https://entradas.example/x" },
      { fecha: "2027-01-16", cuando: "sáb, 16 ene 2027", ciudad: "Madrid", recinto: "Sala Mon", entradas: null },
    ],
    ...cambios,
  };
}

let contenedor;
beforeEach(() => {
  document.body.innerHTML = "";
  contenedor = document.createElement("div");
  document.body.append(contenedor);
});

describe("pintarListado", () => {
  it("pinta un <li class=concierto data-fecha> con <time datetime> por concierto", () => {
    pintarListado(contenedor, vista());
    const items = contenedor.querySelectorAll("ul#conciertos.conciertos > li.concierto");
    expect(items).toHaveLength(2);
    expect(items[0].dataset.fecha).toBe("2027-01-15");
    const time = items[0].querySelector("time");
    expect(time.getAttribute("datetime")).toBe("2027-01-15");
    expect(time.textContent).toBe("vie, 15 ene 2027 · 21:00");
    expect(items[0].querySelector(".lugar strong").textContent).toBe("Bilbao");
    expect(items[0].querySelector(".lugar").textContent).toBe("Bilbao · Stage Live");
  });

  it("el texto malicioso aparece como texto, no como elementos", () => {
    pintarListado(contenedor, vista({
      conciertos: [{ fecha: "2027-01-15", cuando: "<img src=x onerror=alert(1)>", ciudad: "<script>x</script>",
        recinto: "<b>Sala</b>", entradas: null }],
    }));
    expect(contenedor.querySelector("script")).toBeNull();
    expect(contenedor.querySelector("b")).toBeNull();
    expect(contenedor.querySelector("img")).toBeNull();
    expect(contenedor.querySelector(".lugar strong").textContent).toBe("<script>x</script>");
  });

  it("un solo enlace «Entradas» con rel y target correctos", () => {
    pintarListado(contenedor, vista());
    const enlaces = contenedor.querySelectorAll("a.entradas");
    expect(enlaces).toHaveLength(1);
    expect(enlaces[0].textContent).toBe("Entradas");
    expect(enlaces[0].getAttribute("href")).toBe("https://entradas.example/x");
    expect(enlaces[0].getAttribute("rel")).toBe("noopener noreferrer");
    expect(enlaces[0].getAttribute("target")).toBe("_blank");
  });

  it("con conciertos, el mensaje de vacío está oculto", () => {
    pintarListado(contenedor, vista());
    expect(contenedor.querySelector("#sin-conciertos").hidden).toBe(true);
  });

  it("lista vacía: #sin-conciertos visible y sin items", () => {
    pintarListado(contenedor, vista({ conciertos: [] }));
    const vacio = contenedor.querySelector("#sin-conciertos");
    expect(vacio.hidden).toBe(false);
    expect(vacio.textContent).toBe("No hay conciertos anunciados.");
    expect(contenedor.querySelectorAll("li")).toHaveLength(0);
  });

  it("pie con «Fuentes:» y enlaces seguros, y «Última actualización»", () => {
    pintarListado(contenedor, vista({
      fuentes: [{ url: "https://a.org/x", texto: "a.org/x" }, { url: "https://b.org", texto: "b.org" }],
    }));
    const pie = contenedor.querySelector("footer.fuentes");
    expect(pie.textContent).toContain("Fuentes: a.org/x, b.org");
    const enlaces = pie.querySelectorAll("a");
    expect([...enlaces].map((a) => a.getAttribute("href"))).toEqual(["https://a.org/x", "https://b.org"]);
    for (const a of enlaces) {
      expect(a.getAttribute("rel")).toBe("noopener noreferrer");
      expect(a.getAttribute("target")).toBe("_blank");
    }
    expect(pie.textContent).toContain("Última actualización: 2026-12-02");
  });

  it("sin fuentes no pinta la línea de «Fuentes:» pero sí la actualización", () => {
    pintarListado(contenedor, vista({ fuentes: [] }));
    const pie = contenedor.querySelector("footer.fuentes");
    expect(pie.textContent).not.toContain("Fuentes:");
    expect(pie.textContent).toContain("Última actualización: 2026-12-02");
  });

  it("sustituye el contenido anterior del contenedor", () => {
    pintarCargando(contenedor);
    pintarListado(contenedor, vista());
    expect(contenedor.textContent).not.toContain(MENSAJES.es.cargando);
  });
});

describe("estados de carga y error", () => {
  it("pintarCargando muestra el texto del catálogo", () => {
    pintarCargando(contenedor);
    expect(contenedor.textContent).toContain(MENSAJES.es.cargando);
  });

  it("pintarError muestra el mensaje y un botón «Reintentar» que llama al callback", () => {
    const reintentar = vi.fn();
    pintarError(contenedor, reintentar);
    expect(contenedor.textContent).toContain(MENSAJES.es.error);
    const boton = contenedor.querySelector("button.reintentar");
    expect(boton.textContent).toBe("Reintentar");
    expect(boton.getAttribute("type")).toBe("button");
    boton.click();
    expect(reintentar).toHaveBeenCalledOnce();
  });
});

describe("cargarYPintar", () => {
  const DATOS = {
    actualizado_el: "2026-12-02", fuentes: [],
    conciertos: [{ fecha: "2027-01-15", hora: null, ciudad: "Bilbao", recinto: "R", url_entradas: null,
      fuente: "https://ejemplo.org" }],
  };

  it("marca aria-busy mientras carga y pinta el listado al terminar", async () => {
    let resolver;
    const obtener = vi.fn(() => new Promise((r) => { resolver = r; }));
    const promesa = cargarYPintar(contenedor, obtener);
    expect(contenedor.getAttribute("aria-busy")).toBe("true");
    expect(contenedor.textContent).toContain(MENSAJES.es.cargando);
    resolver(DATOS);
    await promesa;
    expect(contenedor.getAttribute("aria-busy")).toBe("false");
    expect(contenedor.querySelectorAll("li.concierto")).toHaveLength(1);
  });

  it("si falla, muestra error y «Reintentar» vuelve a llamar a la API", async () => {
    const obtener = vi.fn()
      .mockRejectedValueOnce(new Error("500"))
      .mockResolvedValueOnce(DATOS);
    await cargarYPintar(contenedor, obtener);
    expect(contenedor.getAttribute("aria-busy")).toBe("false");
    expect(contenedor.textContent).toContain(MENSAJES.es.error);
    contenedor.querySelector("button.reintentar").click();
    await vi.waitFor(() => expect(contenedor.querySelectorAll("li.concierto")).toHaveLength(1));
    expect(obtener).toHaveBeenCalledTimes(2);
  });
});

describe("render.js", () => {
  // Ruta con node:path: en happy-dom, el URL global es el del DOM
  const ruta = join(dirname(fileURLToPath(import.meta.url)), "..", "web", "src", "render.js");
  const fuente = readFileSync(ruta, "utf-8");

  it("no contiene ninguna cadena de UI literal del catálogo", () => {
    for (const texto of Object.values(MENSAJES.es)) {
      const fijo = texto.split("{")[0].trim();
      expect(fuente, `«${fijo}» debería salir de t()`).not.toContain(fijo);
    }
  });

  it("no usa innerHTML", () => {
    expect(fuente).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML/);
  });
});
