// Search over bands, venues and cities (pure, no DOM). URL: ?q=text
export const MAX_QUERY = 80;
const MIN_QUERY = 2;
const TYPE_ORDER = ["band", "venue", "city"];

/** Lowercase, no diacritics, collapsed spaces. */
export function normalize(text) {
  return String(text ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** Query string -> trimmed `q` (max 80 characters). */
export function readQuery(search) {
  return (new URLSearchParams(search ?? "").get("q") ?? "").trim().slice(0, MAX_QUERY);
}

/** Unique entries { type, label, slug?, key } from the concerts and the bands directory. */
export function buildIndex(concerts, bands = []) {
  const seen = new Map();
  const add = (type, label, slug) => {
    if (!label) return;
    const id = `${type}:${slug ?? normalize(label)}`;
    if (!seen.has(id)) seen.set(id, { type, label, ...(slug ? { slug } : {}), key: normalize(label) });
  };
  for (const b of bands) add("band", b.name, b.slug);
  for (const c of concerts) {
    add("band", c.artist ?? c.band, c.bandSlug);
    add("venue", c.venue);
    add("city", c.area ?? c.city);
  }
  return [...seen.values()];
}

/** Word-prefix matches before substring matches; then type, position and alphabetical order. */
export function search(index, query, limit = 8) {
  const q = normalize(query);
  if (q.length < MIN_QUERY) return [];
  const scored = [];
  for (const entry of index) {
    const pos = entry.key.indexOf(q);
    if (pos < 0) continue;
    const prefix = entry.key.split(" ").some((w) => w.startsWith(q));
    scored.push({ entry, prefix, pos });
  }
  scored.sort((a, b) => (b.prefix - a.prefix) || (TYPE_ORDER.indexOf(a.entry.type) - TYPE_ORDER.indexOf(b.entry.type))
    || (a.pos - b.pos) || a.entry.label.localeCompare(b.entry.label, "es"));
  return scored.slice(0, limit).map((s) => s.entry);
}

/** True if the query is in the band, venue, city or area of the concert. */
export function matchesQuery(concert, query) {
  const q = normalize(query);
  if (!q) return true;
  return [concert.artist ?? concert.band, concert.venue, concert.city, concert.area].some((v) => normalize(v).includes(q));
}
