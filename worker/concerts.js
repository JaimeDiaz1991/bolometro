// Lógica pura de la API de conciertos (sin dependencias del runtime de Workers).

/** true si `url` es una cadena que empieza por "https://". */
export function esHttps(url) {
  return typeof url === "string" && url.startsWith("https://");
}

/** Fecha de hoy (AAAA-MM-DD) en Europe/Madrid: el Worker corre en UTC y los conciertos son en España. */
export function hoyEnMadrid(now = new Date()) {
  // en-CA formatea como AAAA-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Conciertos con fecha >= hoy, ordenados por (fecha, hora; sin hora al final del día; ciudad). */
export function proximos(lista, hoy) {
  // Las fechas ISO y las horas HH:MM se comparan bien como texto
  const comparar = (a, b) =>
    a < b ? -1 : a > b ? 1 : 0;
  return lista
    .filter((c) => c.fecha >= hoy)
    .sort((a, b) =>
      comparar(a.fecha, b.fecha) ||
      (a.hora == null) - (b.hora == null) ||
      comparar(a.hora ?? "", b.hora ?? "") ||
      comparar(a.ciudad, b.ciudad));
}

/** Cuerpo de GET /api/conciertos: próximos conciertos con las URLs no https saneadas. */
export function respuestaConciertos(datos, hoy) {
  const conciertos = proximos(datos.conciertos ?? [], hoy).map((c) => ({
    fecha: c.fecha,
    hora: c.hora ?? null,
    ciudad: c.ciudad,
    recinto: c.recinto,
    url_entradas: esHttps(c.url_entradas) ? c.url_entradas : null,
    fuente: c.fuente,
  }));
  return {
    artista: datos.artista,
    actualizado_el: datos.actualizado_el,
    hoy,
    fuentes: (datos.fuentes ?? []).filter(esHttps),
    conciertos,
  };
}
