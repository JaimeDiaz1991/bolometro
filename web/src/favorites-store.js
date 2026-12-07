// Local favorites persistence (browser only, no login, no network).
// Current format: { version: 2, bands: [{ id, addedAt }] }. Old { v: 1, slugs } data is migrated on read.
// The historical key is kept: the format is detected by its shape, not by the key.
export const STORAGE_KEY = "bolometro.favorites.v1";
export const CURRENT_VERSION = 2;
export const MAX_FAVORITES = 200;
const ID_PATTERN = /^[a-z0-9-]+$/;

const validId = (id) => typeof id === "string" && ID_PATTERN.test(id);

/** Valid ISO date from an ISO string or a number; otherwise `fallback`. */
function toIso(value, fallback) {
  if (typeof value !== "string" && typeof value !== "number") return fallback;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? fallback : date.toISOString();
}

// Migrations by source version: each returns data in the next version.
const migrations = {
  1: (data, now) => ({ version: 2, bands: (Array.isArray(data.slugs) ? data.slugs : []).map((id) => ({ id, addedAt: now })) }),
};

/** Cleans entries: valid unique ids, valid addedAt, capped. */
function cleanBands(list, now) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const bands = [];
  for (const item of list) {
    if (!item || typeof item !== "object" || !validId(item.id) || seen.has(item.id)) continue;
    seen.add(item.id);
    bands.push({ id: item.id, addedAt: toIso(item.addedAt, now) });
  }
  return bands.slice(0, MAX_FAVORITES);
}

/** Stored text -> { bands, migrated }. Never throws: anything odd gives an empty list. */
export function parseStored(text, now = new Date().toISOString()) {
  try {
    let data = JSON.parse(text);
    if (!data || typeof data !== "object" || Array.isArray(data)) return { bands: [], migrated: false };
    let migrated = false;
    if (data.v === 1 && migrations[1]) {
      data = migrations[1](data, now);
      migrated = true;
    }
    if (data.version !== CURRENT_VERSION) return { bands: [], migrated: false };
    return { bands: cleanBands(data.bands, now), migrated };
  } catch {
    return { bands: [], migrated: false };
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
 * `storage`, `target` ("storage" events) and `now` are injectable for tests.
 * If storage is missing or fails, the list lives in memory and status() is "error".
 */
export function createFavoritesStore({
  storage = defaultStorage(),
  target = globalThis.window,
  now = () => new Date().toISOString(),
} = {}) {
  let bands = [];
  let state = storage ? "ok" : "error";
  const listeners = new Set();
  const notify = () => listeners.forEach((fn) => fn());

  function save() {
    try {
      if (!storage) throw new Error("no storage");
      storage.setItem(STORAGE_KEY, JSON.stringify({ version: CURRENT_VERSION, bands }));
      state = "ok";
      return true;
    } catch {
      state = "error"; // quota, private mode...
      return false;
    }
  }

  function load() {
    try {
      const result = parseStored(storage?.getItem(STORAGE_KEY) ?? null, now());
      bands = result.bands;
      if (result.migrated) save();
    } catch {
      state = "error"; // reading blocked: keep what is in memory
    }
  }

  load();
  // Another tab changed the list (key = KEY) or cleared the storage (key = null)
  target?.addEventListener?.("storage", (event) => {
    if (event.key !== null && event.key !== STORAGE_KEY) return;
    load();
    notify();
  });

  const has = (id) => bands.some((b) => b.id === id);

  const api = {
    getAll: () => bands.map((b) => ({ ...b })),
    isFavorite: has,
    status: () => state,
    add(id) {
      if (!validId(id)) return { ok: false, favorite: false };
      if (has(id)) return { ok: true, favorite: true };
      if (bands.length >= MAX_FAVORITES) return { ok: false, favorite: false };
      bands = [...bands, { id, addedAt: toIso(now(), new Date().toISOString()) }];
      const ok = save();
      notify();
      return { ok, favorite: true };
    },
    remove(id) {
      if (!has(id)) return { ok: true, favorite: false };
      bands = bands.filter((b) => b.id !== id);
      const ok = save();
      notify();
      return { ok, favorite: false };
    },
    /** Adds several ids with a single write and a single notification. Returns how many were added. */
    addMany(ids) {
      const fresh = [...new Set(ids)].filter((id) => validId(id) && !has(id)).slice(0, MAX_FAVORITES - bands.length);
      if (fresh.length === 0) return { ok: true, added: 0 };
      const addedAt = toIso(now(), new Date().toISOString());
      bands = [...bands, ...fresh.map((id) => ({ id, addedAt }))];
      const ok = save();
      notify();
      return { ok, added: fresh.length };
    },
    toggle: (id) => (has(id) ? api.remove(id) : api.add(id)),
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    /** Drops ids that no longer exist. An empty list means "unknown": nothing is removed. */
    prune(knownIds) {
      const known = new Set(knownIds ?? []);
      if (known.size === 0) return;
      const kept = bands.filter((b) => known.has(b.id));
      if (kept.length === bands.length) return;
      bands = kept;
      save();
      notify();
    },
  };
  return api;
}

// Shared instance
export const favoritesStore = createFavoritesStore();
