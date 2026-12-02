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

/** SHA-256 en hexadecimal, truncado a 32 caracteres (crypto.subtle existe en Workers y en Node 20+). */
export async function sha256Hex(texto) {
  const huella = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(huella)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

/** true si la cabecera If-None-Match coincide con `etag` (comparación débil, lista y `*`). */
export function coincideEtag(cabecera, etag) {
  if (!cabecera || typeof etag !== "string") return false;
  const quitarW = (e) => e.trim().replace(/^W\//, "");
  if (cabecera.trim() === "*") return true;
  return cabecera.split(",").some((e) => quitarW(e) === quitarW(etag));
}

// Hash de los datos, memoizado por objeto (los datos solo cambian con un despliegue nuevo).
const hashesDatos = new WeakMap();

/** Clave de la Cache API: GET sintético con hash de los datos y fecha de hoy (Madrid); rota sola a medianoche. */
export async function claveCache(datos, hoy) {
  let hash = hashesDatos.get(datos);
  if (!hash) {
    hash = await sha256Hex(JSON.stringify(datos));
    hashesDatos.set(datos, hash);
  }
  return new Request(`https://cache.bolometro.invalid/api/conciertos/${hash}/${hoy}`);
}

/** Segundos hasta la próxima medianoche de Europe/Madrid, entre 1 y 86400 (los días de 23/25 h se acotan). */
export function segundosHastaMedianoche(ahora = new Date()) {
  const hoy = hoyEnMadrid(ahora);
  const [a, m, d] = hoy.split("-").map(Number);
  const manana = new Date(Date.UTC(a, m - 1, d + 1));
  const fechaManana = manana.toISOString().slice(0, 10);
  // La medianoche de Madrid es 00:00 UTC menos el desfase (1 h en invierno, 2 h en verano)
  for (const desfase of [3600_000, 7200_000]) {
    const t = manana.getTime() - desfase;
    if (hoyEnMadrid(new Date(t)) === fechaManana && hoyEnMadrid(new Date(t - 1000)) === hoy) {
      const segundos = Math.ceil((t - ahora.getTime()) / 1000);
      return Math.min(86400, Math.max(1, segundos));
    }
  }
  return 86400;
}
