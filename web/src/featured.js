// BOLO-109: featured next-concert block (pure rules, no DOM)
import { hasFilters } from "./filters.js";

/** True when the featured block may show: no filters, no search, no selected day, no map city. */
export function canFeature(state = {}) {
  return !hasFilters(state.filters ?? {}) && !state.selectedDate && !state.mapCity;
}

/** First upcoming concert (the one marked `isNext`) among those listed, or null. */
export function pickFeatured(listed, state = {}) {
  if (!canFeature(state)) return null;
  return listed.find((c) => c.isNext) ?? null;
}

/** Stamp key: "today" | "tomorrow" | "days" (with count); null if the distance is unknown. */
export function stampKind(daysTo) {
  if (!Number.isInteger(daysTo) || daysTo < 0) return null;
  return daysTo === 0 ? "today" : daysTo === 1 ? "tomorrow" : "days";
}
