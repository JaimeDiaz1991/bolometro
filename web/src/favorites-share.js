// Pure helpers to move favorites between devices: share link (?g=a,b) and JSON backup.
// Only public band slugs travel; nothing personal.
import { MAX_FAVORITES, parseStored } from "./favorites.js";
import { SITE_ORIGIN } from "./site.js";

export const MAX_IMPORT_BYTES = 10 * 1024;
const SLUG_PATTERN = /^[a-z0-9-]+$/;

/** "?g=a,b" -> unique valid slugs (capped). Anything odd is ignored. */
export function parseShareParam(search) {
  const raw = new URLSearchParams(search ?? "").get("g");
  if (!raw) return [];
  const slugs = raw.split(",").filter((s) => SLUG_PATTERN.test(s));
  return [...new Set(slugs)].slice(0, MAX_FAVORITES);
}

/** Absolute share link; `lang` "en" adds the /en prefix. */
export function buildShareUrl(slugs, { origin = SITE_ORIGIN, lang = "es" } = {}) {
  const prefix = lang === "en" ? "/en" : "";
  return `${origin}${prefix}/favorites?g=${slugs.join(",")}`;
}

/** Same format as localStorage, as text for a file. */
export const exportJson = (slugs) => JSON.stringify({ v: 1, slugs }, null, 2);

/** File text -> slugs, or null if it is not a valid backup (broken JSON, other version). */
export function parseImport(text) {
  try {
    const data = JSON.parse(text);
    if (!data || data.v !== 1 || !Array.isArray(data.slugs)) return null;
  } catch {
    return null;
  }
  return parseStored(text);
}

/** Union without duplicates, capped. `added` are new slugs kept, `skipped` those left out by the cap. */
export function mergeFavorites(current, incoming) {
  const merged = [...current];
  let added = 0;
  let skipped = 0;
  for (const slug of new Set(incoming)) {
    if (merged.includes(slug)) continue;
    if (merged.length >= MAX_FAVORITES) skipped++;
    else { merged.push(slug); added++; }
  }
  return { slugs: merged, added, skipped };
}
