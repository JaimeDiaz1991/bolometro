// Data access layer. Async API so it can be swapped for D1 without touching callers.
import { upcoming } from "./concerts.js";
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
    async listConcerts({ from, band, style } = {}) {
      const all = bands
        .filter((b) => (!band || b.slug === band) && (!style || hasStyle(b, style)))
        .flatMap((b) => (b.concerts ?? []).map((c) => ({ ...c, band: { slug: b.slug, name: b.name } })));
      return from ? upcoming(all, from) : upcoming(all, "0000-00-00");
    },
    async listStyles() {
      return styles;
    },
    async related(slug) {
      const base = bands.find((b) => b.slug === slug);
      if (!base) return [];
      const direct = new Set(own(base));
      const indirect = new Set([...direct].flatMap(ancestors));
      const score = (b) => {
        const s = own(b);
        return 2 * s.filter((x) => direct.has(x)).length +
          s.flatMap((x) => [x, ...ancestors(x)]).filter((x) => indirect.has(x)).length;
      };
      return bands
        .filter((b) => b.slug !== slug)
        .map((b) => ({ b, n: score(b) }))
        .filter((x) => x.n > 0)
        .sort((x, y) => y.n - x.n || byName(x.b, y.b))
        .map((x) => summary(x.b));
    },
  };
}

export const defaultRepository = createRepository({ bands: indexBands, styles: indexStyles });
