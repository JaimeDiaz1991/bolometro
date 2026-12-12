// Data access layer. Async API so it can be swapped for D1 without touching callers.
import { todayInMadrid, upcoming } from "./concerts.js";
import { assignConcertSlugs } from "./concert-slug.js";
import { rankRelated } from "./related.js";
import { createCoordsLookup } from "./venues-coords.js";
import { bands as indexBands, styles as indexStyles, coords as indexCoords, festivals as indexFestivals, rumors as indexRumors } from "./data-index.generated.js";

const summary = ({ slug, name, styles }) => ({ slug, name, styles });
const byName = (a, b) => a.name.localeCompare(b.name, "es");

export function createRepository({ bands: rawBands, styles, coords, festivals = [], rumors = [] }) {
  // Every concert carries its stable slug (see concert-slug.js)
  const bands = rawBands.map((b) => ({ ...b, concerts: assignConcertSlugs(b) }));
  const coordsOf = createCoordsLookup(coords);
  // Each concert carries lat/lon (venue first, then city) or null
  const withBand = (b) => b.concerts.map((c) => ({ ...c, ...(coordsOf(c.city, c.venue) ?? { lat: null, lon: null }), band: { slug: b.slug, name: b.name }, festival: c.festival ?? null }));
  const parentOf = new Map(styles.map((s) => [s.slug, s.parent]));
  const own = (b) => [b.styles?.primary, ...(b.styles?.secondary ?? [])].filter(Boolean);
  const ancestors = (slug) => {
    const out = [];
    for (let p = parentOf.get(slug); p && !out.includes(p); p = parentOf.get(p)) out.push(p);
    return out;
  };
  // A band matches a style if it has it, or one of its styles descends from it
  const hasStyle = (b, style) => own(b).some((s) => s === style || ancestors(s).includes(style));

  // SHA-256 of the raw data, computed on first use (no crypto in global scope)
  let version;
  const hashData = async () => {
    const text = JSON.stringify({ bands: rawBands, styles, coords, festivals, rumors });
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  };

  return {
    dataVersion() {
      return (version ??= hashData());
    },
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
    async listConcerts({ from, band, style, bandIds, festivals = "include" } = {}) {
      const all = bands
        .filter((b) => (!bandIds || bandIds.includes(b.slug)) && (!band || b.slug === band) && (!style || hasStyle(b, style)))
        .flatMap(withBand)
        .filter((c) => festivals === "only" ? c.festival : festivals === "exclude" ? !c.festival : true);
      return from ? upcoming(all, from) : upcoming(all, "0000-00-00");
    },
    // One concert by slug (past ones too: the URL is stable) or null
    async getConcert(slug) {
      return bands.flatMap(withBand).find((c) => c.slug === slug) ?? null;
    },
    // Every concert, past ones too (the sitemap keeps the future ones)
    async listAllConcerts() {
      return bands.flatMap(withBand);
    },
    async listRumors() {
      return rumors;
    },
    async listFestivals() {
      return festivals;
    },
    // A festival with its lineup: every linked concert (the bands of the catalog), by date
    async getFestival(slug) {
      const f = festivals.find((x) => x.slug === slug);
      if (!f) return null;
      const lineup = upcoming(bands.flatMap(withBand).filter((c) => c.festival === slug), "0000-00-00");
      return { ...f, lineup };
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

export const defaultRepository = createRepository({ bands: indexBands, styles: indexStyles, coords: indexCoords, festivals: indexFestivals, rumors: indexRumors });
