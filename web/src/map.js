// Builds a map search URL from the venue and city (the data has no street addresses).
const MAPS_SEARCH = "https://www.google.com/maps/search/?api=1&query=";

const clean = (value) => (typeof value === "string" ? value.trim() : "");

/** Returns the maps URL for a concert, or null if it has neither venue nor city. */
export function mapsUrl(concert) {
  const query = [clean(concert?.venue), clean(concert?.city)].filter(Boolean).join(", ");
  return query ? MAPS_SEARCH + encodeURIComponent(query) : null;
}
