// Unique, stable slug of a concert: {band}-{city}-{venue}-{YYYY-MM-DD}. It only depends on the content.

/** Lowercase, no accents, only [a-z0-9] separated by hyphens. */
export function slugify(text) {
  return String(text ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** Base slug (no collision suffix). */
export function concertSlug(band, c) {
  return [band.slug, slugify(c.city), slugify(c.venue), c.date].filter(Boolean).join("-");
}

/** The band's concerts with `slug`; if two share the base, -2, -3... by time (no time last). */
export function assignConcertSlugs(band) {
  const list = (band.concerts ?? []).map((c) => ({ ...c, slug: concertSlug(band, c) }));
  const groups = new Map();
  for (const c of list) groups.set(c.slug, [...(groups.get(c.slug) ?? []), c]);
  for (const [base, group] of groups) {
    if (group.length < 2) continue;
    [...group]
      .sort((a, b) => (a.time == null) - (b.time == null) || String(a.time ?? "").localeCompare(String(b.time ?? "")))
      .forEach((c, i) => { if (i > 0) c.slug = `${base}-${i + 1}`; });
  }
  return list;
}
