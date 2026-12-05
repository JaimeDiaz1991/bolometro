// Favorite bands, kept only in this browser (localStorage). No login, no network.
// Format: { v: 1, slugs: [...] } under a versioned key. Reads are tolerant: anything odd becomes an empty list.
export const KEY = "bolometro.favorites.v1";
export const MAX_FAVORITES = 200;
const SLUG_PATTERN = /^[a-z0-9-]+$/;

const validSlug = (slug) => typeof slug === "string" && SLUG_PATTERN.test(slug);

/** Raw stored text -> clean list (valid, unique strings, capped). */
export function parseStored(text) {
  try {
    const data = JSON.parse(text);
    if (!data || data.v !== 1 || !Array.isArray(data.slugs)) return [];
    return [...new Set(data.slugs.filter(validSlug))].slice(0, MAX_FAVORITES);
  } catch {
    return [];
  }
}

function defaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * Favorites store. `storage` and `target` (where "storage" events arrive) are injectable for tests.
 * If storage is missing or throws, the list lives in memory for the session and status() is "error".
 */
export function createFavorites({ storage = defaultStorage(), target = globalThis.window } = {}) {
  let slugs = [];
  let state = storage ? "ok" : "error";
  const listeners = new Set();
  const notify = () => listeners.forEach((fn) => fn());

  function load() {
    try {
      slugs = parseStored(storage?.getItem(KEY) ?? null);
    } catch {
      state = "error"; // reading is blocked: keep what we have in memory
    }
  }

  function save() {
    try {
      if (!storage) throw new Error("no storage");
      storage.setItem(KEY, JSON.stringify({ v: 1, slugs }));
      state = "ok";
      return true;
    } catch {
      state = "error"; // quota, private mode...
      return false;
    }
  }

  load();
  // Another tab changed the list (key = KEY) or cleared the storage (key = null)
  target?.addEventListener?.("storage", (event) => {
    if (event.key !== null && event.key !== KEY) return;
    load();
    notify();
  });

  const api = {
    list: () => [...slugs],
    has: (slug) => slugs.includes(slug),
    status: () => state,
    add(slug) {
      if (!validSlug(slug)) return { ok: false, favorite: false };
      if (slugs.includes(slug)) return { ok: true, favorite: true };
      if (slugs.length >= MAX_FAVORITES) return { ok: false, favorite: false };
      slugs = [...slugs, slug];
      const ok = save();
      notify();
      return { ok, favorite: true };
    },
    remove(slug) {
      if (!slugs.includes(slug)) return { ok: true, favorite: false };
      slugs = slugs.filter((s) => s !== slug);
      const ok = save();
      notify();
      return { ok, favorite: false };
    },
    /** Adds several slugs with a single write and a single notification. Returns how many were added. */
    addMany(list) {
      const fresh = [...new Set(list)].filter((s) => validSlug(s) && !slugs.includes(s)).slice(0, MAX_FAVORITES - slugs.length);
      if (fresh.length === 0) return { ok: true, added: 0 };
      slugs = [...slugs, ...fresh];
      const ok = save();
      notify();
      return { ok, added: fresh.length };
    },
    toggle: (slug) => (slugs.includes(slug) ? api.remove(slug) : api.add(slug)),
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    /** Drops slugs that no longer exist. An empty list means "unknown", so nothing is removed. */
    prune(knownSlugs) {
      const known = new Set(knownSlugs ?? []);
      if (known.size === 0) return;
      const kept = slugs.filter((s) => known.has(s));
      if (kept.length === slugs.length) return;
      slugs = kept;
      save();
      notify();
    },
  };
  return api;
}

// Shared instance used by the UI
export const favorites = createFavorites();
