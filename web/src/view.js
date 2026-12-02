// Datos de la API -> modelo de vista (puro, sin DOM). Lo pueden reutilizar otros renderizadores.
import { formatearFecha } from "./formato.js";

const esHttps = (url) => typeof url === "string" && url.startsWith("https://");

export function modeloDeVista(datos, locale = "es") {
  return {
    actualizado: datos.actualizado_el ?? "",
    fuentes: (datos.fuentes ?? [])
      .filter(esHttps)
      .map((url) => ({ url, texto: url.slice("https://".length) })),
    conciertos: (datos.conciertos ?? []).map((c) => ({
      fecha: c.fecha,
      cuando: formatearFecha(c.fecha, locale) + (c.hora ? ` · ${c.hora}` : ""),
      ciudad: c.ciudad,
      recinto: c.recinto,
      entradas: esHttps(c.url_entradas) ? c.url_entradas : null,
    })),
  };
}
