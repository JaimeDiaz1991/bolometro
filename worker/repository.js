// Data access layer. Async API so it can be swapped for D1 without touching callers.
import { todayInMadrid, upcoming } from "./concerts.js";
import { rankRelated } from "./related.js";
import { bands as indexBands, styles as indexStyles } from "./data-index.generated.js";

const summary = ({ slug, name, styles }) => ({ slug, name, styles });
const byName = (a, b) => a.name.localeCompare(b.name, "es");

export function createRepository({ bands, styles }) {
  const parentOf = new Map(styles.map((s) => [s.slug, s.parent]));
  const own = (b) => [b.styles?.primary, ...(b.styles?.secondary ?? [])].filter(Boolean);
  const ancestors = (slug) => {
    const out = [];
    for (let p = parentOf.get(slug); p && !out.includes(p); p = parentOf.get(p)) out.push(p);
    return out;
  };
  // A band matches a style if it has it, or one of its styles descends from it
  const hasStyle = (b, style) => own(b).some((s) => s === style || ancestors(s).includes(style));

  return {
    async listBands() {
      return bands.map(summary).sort(byName);
    },
    async getBand(slug) {
      return bands.find((b) => b.slug === slug) ?? null;
    },
    // Found bands in the order of `ids`, plus the unknown ones
    async getBands(ids) {
      const found = ids.map((id) => bands.find((b) => b.slug === id)).filter(Boolean);
      return { found, notFound: ids.filter((id) => !bands.some((b) => b.slug === id)) };
    },
    async listConcerts({ from, band, style, bandIds } = {}) {
      const all = bands
        .filter((b) => (!bandIds || bandIds.includes(b.slug)) && (!band || b.slug === band) && (!style || hasStyle(b, style)))
        .flatMap((b) => (b.concerts ?? []).map((c) => ({ ...c, band: { slug: b.slug, name: b.name } })));
      return from ? upcoming(all, from) : upcoming(all, "0000-00-00");
    },
    async listStyles() {
      return styles;
    },
    // Top 5 de grupos relacionados, o null si el slug no existe
    async related(slug, { today = todayInMadrid() } = {}) {
      const base = bands.find((b) => b.slug === slug);
      if (!base) return null;
      return rankRelated(base, bands, { today }).map(({ band, score, reasons }) => ({ ...summary(band), score, reasons }));
    },
  };
}

export const defaultRepository = createRepository({ bands: indexBands, styles: indexStyles });
