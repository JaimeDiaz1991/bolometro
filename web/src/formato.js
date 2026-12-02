// Formato de fechas con Intl (locale parametrizable para la futura traducción).

/** "2027-01-15" -> p. ej. "vie, 15 ene 2027" en "es". El texto exacto depende de la versión de ICU. */
export function formatearFecha(iso, locale = "es") {
  // La fecha ISO se interpreta y se formatea en UTC para que no se desplace un día por la zona del navegador
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));
}
