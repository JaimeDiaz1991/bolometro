// Catálogo de textos de la UI. Para traducir, añadir otro idioma con las mismas claves.
export const MESSAGES = {
  es: {
    loading: "Cargando conciertos…",
    error: "No se pudieron cargar los conciertos.",
    retry: "Reintentar",
    noConcerts: "No hay conciertos anunciados.",
    tickets: "Entradas",
    sources: "Fuentes:",
    updated: "Última actualización: {date}",
  },
};

/** Texto de `key` en `locale`, sustituyendo {param}. Si no existe, devuelve la clave. */
export function t(key, params = {}, locale = "es") {
  const text = MESSAGES[locale]?.[key] ?? MESSAGES.es[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? ""));
}
