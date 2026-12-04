// Helper for the favorites flow tests: mounts the real app (renderRoute + router) in happy-dom
// with a fake API and a fake localStorage. Each mount imports fresh modules (vi.resetModules), so the
// `favorites` singleton and the one-time storage note do not leak between tests.
import { vi } from "vitest";

export const STYLES = [{ slug: "rock", name: { es: "Rock", en: "Rock" } }, { slug: "punk", name: { es: "Punk", en: "Punk" } }];
export const BANDS = [
  { slug: "uno", name: "Uno", styles: { primary: "rock", secondary: [] } },
  { slug: "dos", name: "Dos", styles: { primary: "punk", secondary: [] } },
  { slug: "tres", name: "Tres", styles: { primary: "rock", secondary: [] } },
];
const concert = (slug, name, date, city) => ({
  date, time: "21:00", city, venue: "Sala", band: { slug, name }, ticket_url: "https://example.com/t",
});
export const CONCERTS = [
  concert("uno", "Uno", "2027-03-10", "Madrid"),
  concert("dos", "Dos", "2027-04-02", "Sevilla"),
  concert("dos", "Dos", "2027-05-02", "Madrid"),
  concert("tres", "Tres", "2027-06-01", "Bilbao"),
];

/** In-memory storage. `mode`: "ok" | "full" (setItem throws QuotaExceededError) | "blocked" (everything throws). */
export function fakeStorage(initial = {}, mode = "ok") {
  const data = new Map(Object.entries(initial));
  const storage = {
    mode,
    data,
    getItem(key) {
      if (storage.mode === "blocked") throw new DOMException("denied", "SecurityError");
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      if (storage.mode === "blocked") throw new DOMException("denied", "SecurityError");
      if (storage.mode === "full") throw new DOMException("quota", "QuotaExceededError");
      data.set(key, String(value));
    },
    removeItem: (key) => data.delete(key),
    clear: () => data.clear(),
  };
  return storage;
}

/** Fake API; any function can be replaced (for example with one that rejects). */
export function fakeApi(overrides = {}) {
  return {
    fetchConcerts: async () => ({ concerts: CONCERTS, sources: [] }),
    fetchBands: async () => ({ bands: BANDS }),
    fetchStyles: async () => ({ styles: STYLES }),
    fetchBand: async (slug) => {
      const band = BANDS.find((b) => b.slug === slug);
      return {
        ...band, concerts: CONCERTS.filter((c) => c.band.slug === slug), sources: [],
        related: BANDS.filter((b) => b.slug !== slug),
      };
    },
    ...overrides,
  };
}

let originalStorage;
export const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

/**
 * Mounts the app at `path`. `storage`: a Storage-like object or `"throws"` (reading the property throws).
 * Returns the fresh modules, the containers and some helpers.
 */
export async function mountApp({ path = "/", storage = fakeStorage(), api = fakeApi() } = {}) {
  vi.resetModules();
  if (storage === "throws") {
    originalStorage ??= Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", { configurable: true, get() { throw new DOMException("denied", "SecurityError"); } });
  } else {
    vi.stubGlobal("localStorage", storage);
  }
  const app = await import("../../web/src/app.js");
  const router = await import("../../web/src/router.js");
  const store = await import("../../web/src/favorites.js");
  const i18n = await import("../../web/src/i18n.js");
  const toast = await import("../../web/src/toast.js");
  i18n.setLanguage("es", { storage: null });
  history.replaceState(null, "", path);
  document.body.innerHTML = "<h1>Bolometro</h1><main><div id='listing'></div><nav id='extras'></nav></main>";
  const listing = document.getElementById("listing");
  const extras = document.getElementById("extras");
  toast.mountToast();
  const stop = router.startRouter((route) => app.renderRoute({ listing, extras }, route, api, { focus: true }));
  await app.renderRoute({ listing, extras }, router.parseRoute(location.pathname), api);
  await settle();
  const ctx = {
    KEY: store.KEY, MAX_FAVORITES: store.MAX_FAVORITES, fav: store.favorites, createFavorites: store.createFavorites, app, router, storage, api, listing, extras, i18n, stop,
    toast: () => document.getElementById("toast"),
    heart: (slug, root = document) => root.querySelector(`button.fav[data-slug="${slug}"]`),
    hearts: (slug) => [...document.querySelectorAll(`button.fav[data-slug="${slug}"]`)],
    saved: () => JSON.parse(storage?.data?.get?.(store.KEY) ?? "null"),
    go: async (to) => { router.navigate(to); await settle(); },
  };
  return ctx;
}

export function unmountApp(ctx) {
  ctx?.stop?.();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  if (originalStorage) Object.defineProperty(globalThis, "localStorage", originalStorage); // after the "throws" mode
  originalStorage = undefined;
}
