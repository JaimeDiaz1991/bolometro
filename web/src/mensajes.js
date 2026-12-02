// Catálogo de textos de la UI. Para traducir, añadir otro idioma con las mismas claves.
export const MENSAJES = {
  es: {
    cargando: "Cargando conciertos…",
    error: "No se pudieron cargar los conciertos.",
    reintentar: "Reintentar",
    sinConciertos: "No hay conciertos anunciados.",
    entradas: "Entradas",
    fuentes: "Fuentes:",
    actualizado: "Última actualización: {fecha}",
  },
};

/** Texto de `clave` en `locale`, sustituyendo {param}. Si no existe, devuelve la clave. */
export function t(clave, params = {}, locale = "es") {
  const texto = MENSAJES[locale]?.[clave] ?? MENSAJES.es[clave] ?? clave;
  return texto.replace(/\{(\w+)\}/g, (_, nombre) => String(params[nombre] ?? ""));
}
