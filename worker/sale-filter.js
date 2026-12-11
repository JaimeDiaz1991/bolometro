// BOLO-151: filtro `?sale=` de /api/concerts. Usa la misma clasificacion que la agenda del cliente
// (web/src/sales-agenda.js) para que servidor y front no se separen.
import { buildSalesAgenda, SECTION_IDS } from "../web/src/sales-agenda.js";

export const SALE_VALUES = SECTION_IDS;

/** Conciertos de la seccion `value`; `now` fija el instante (el servidor solo conoce el dia, el cliente repartira con su reloj). */
export function filterBySale(concerts, value, now = new Date()) {
  const withBand = concerts.map((c) => ({ ...c, bandSlug: c.bandSlug ?? c.band?.slug }));
  const section = buildSalesAgenda(withBand, { now }).find((s) => s.id === value);
  const keep = new Set(section?.items.map((i) => i.concert.slug));
  return concerts.filter((c) => keep.has(c.slug));
}
