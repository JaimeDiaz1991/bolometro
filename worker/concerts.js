// Lógica pura de la API de conciertos (sin dependencias del runtime de Workers).

/** true si `url` es una cadena que empieza por "https://". */
export function isHttps(url) {
  return typeof url === "string" && url.startsWith("https://");
}

/** Fecha de hoy (AAAA-MM-DD) en Europe/Madrid: el Worker corre en UTC y los conciertos son en España. */
export function todayInMadrid(now = new Date()) {
  // en-CA formatea como AAAA-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Conciertos con fecha >= hoy, ordenados por (fecha, hora; sin hora al final del día; ciudad). */
export function upcoming(list, today) {
  // Las fechas ISO y las horas HH:MM se comparan bien como texto
  const compare = (a, b) =>
    a < b ? -1 : a > b ? 1 : 0;
  return list
    .filter((c) => c.date >= today)
    .sort((a, b) =>
      compare(a.date, b.date) ||
      (a.time == null) - (b.time == null) ||
      compare(a.time ?? "", b.time ?? "") ||
      // Las ciudades se ordenan como en español («Ávila» antes que «Bilbao»)
      String(a.city).localeCompare(String(b.city), "es"));
}

/** Cuerpo de GET /api/concerts: próximos conciertos con las URLs no https saneadas. */
export function concertsResponse(data, today) {
  const concerts = upcoming(data.concerts ?? [], today).map((c) => ({
    date: c.date,
    time: c.time ?? null,
    city: c.city,
    venue: c.venue,
    ticket_url: isHttps(c.ticket_url) ? c.ticket_url : null,
    source: isHttps(c.source) ? c.source : null,
  }));
  return {
    artist: data.artist,
    updated_on: data.updated_on,
    today,
    sources: (data.sources ?? []).filter(isHttps),
    concerts,
  };
}
