// Thin adapter over favorites-store.js: keeps the slug-based API the UI uses.
import { createFavoritesStore, favoritesStore, STORAGE_KEY, MAX_FAVORITES, parseStored as parseStoredBands } from "./favorites-store.js";

export const KEY = STORAGE_KEY;
export { MAX_FAVORITES, favoritesStore };

/** Stored text (v1 or v2) -> list of slugs. */
export const parseStored = (text) => parseStoredBands(text).bands.map((b) => b.id);

function adapt(store) {
  return {
    list: () => store.getAll().map((b) => b.id),
    has: store.isFavorite,
    status: store.status,
    add: store.add,
    remove: store.remove,
    addMany: store.addMany,
    toggle: store.toggle,
    subscribe: store.subscribe,
    prune: store.prune,
  };
}

export function createFavorites(options) {
  return adapt(createFavoritesStore(options));
}

// Shared instance used by the UI (same store as favoritesStore)
export const favorites = adapt(favoritesStore);
