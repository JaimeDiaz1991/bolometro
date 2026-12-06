// Ink of each style (BOLO-106): token `tint-<slug>`. Substyles inherit the parent ink; without one, the neutral ink.
// Red is never used on style labels.
const TINTED = new Set(["blues", "electronica", "indie", "reggae", "folk", "funk", "jazz", "flamenco", "punk", "hip-hop", "metal"]);

/** Ink token name (`tint-punk`, `tint-default`...) for a style slug; `styles` = data/styles.json (slug, parent). */
export function styleTint(slug, styles) {
  const bySlug = new Map(styles.map((s) => [s.slug, s]));
  for (let cur = bySlug.get(slug), n = 0; cur && n < 5; cur = bySlug.get(cur.parent), n++) {
    if (TINTED.has(cur.slug)) return `tint-${cur.slug}`;
  }
  return "tint-default";
}
