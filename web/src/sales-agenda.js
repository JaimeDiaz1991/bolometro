// BOLO-151: agenda de ventas (logica pura, sin DOM). Reutiliza la clasificacion de la franja.
import { saleState } from "./shared/sale-state.ts";
import { deadlineMs, SOON_DAYS } from "./ticket-strip.js";

export const SECTION_IDS = ["registration", "presale", "soon", "limited", "back", "new"];
const DAY_MS = 86_400_000;

/** Seccion de un estado de venta, o null. Va a una sola seccion, por prioridad. */
function sectionOf(state, deadline, now) {
  const ahead = deadline === null ? null : deadline - now.getTime();
  if (state.kind === "registration_open" && ahead !== null && ahead > 0) return "registration";
  if (state.kind === "presale_open") return "presale";
  if (state.kind === "on_sale_soon" && ahead !== null && ahead > 0 && ahead <= SOON_DAYS * DAY_MS) return "soon";
  if (state.kind === "limited") return "limited";
  if (state.kind === "back_on_sale") return "back";
  if (state.isNew && !["cancelled", "postponed", "sold_out", "unknown"].includes(state.kind)) return "new";
  return null;
}

/** Secciones no vacias `{ id, items: [{ concert, state, deadline }] }`: preferidos primero, luego cierre. */
export function buildSalesAgenda(concerts, { now = new Date(), favorites = new Set() } = {}) {
  const items = concerts.flatMap((c) => {
    const siblings = concerts.filter((o) => o.bandSlug === c.bandSlug);
    const state = saleState(c, now, siblings);
    const deadline = deadlineMs(state);
    const id = sectionOf(state, deadline, now);
    return id ? [{ id, concert: c, state, deadline }] : [];
  });
  const fav = (i) => (favorites.has(i.concert.bandSlug) ? 0 : 1);
  const key = (i) => (i.deadline === null || i.deadline === Infinity ? Number.MAX_SAFE_INTEGER : i.deadline);
  const byDate = (a, b) => String(a.concert.date).localeCompare(String(b.concert.date)) || String(a.concert.slug).localeCompare(String(b.concert.slug));
  return SECTION_IDS.map((id) => ({
    id,
    items: items.filter((i) => i.id === id).sort((a, b) => fav(a) - fav(b) || key(a) - key(b) || byDate(a, b)),
  })).filter((s) => s.items.length > 0);
}

/** Agrupa por dia del hito (Madrid) y anade la hora a cada fila: `[{ day, items: [{ ...item, time }] }]`. */
export function groupByMilestoneDay(items) {
  const days = new Map();
  for (const item of items) {
    const at = item.state.opensAt ?? item.state.closesAt ?? item.state.registrationEndsAt ?? "";
    const [day = "", time = ""] = at.split("T");
    if (!days.has(day)) days.set(day, []);
    days.get(day).push({ ...item, time });
  }
  return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([day, list]) => ({ day, items: list }));
}
