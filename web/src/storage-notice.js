// "Saved on this device" notice: shown once and remembered in localStorage.
// If storage fails it falls back to memory (once per page load). Never throws.
export const NOTICE_KEY = "bolometro.favorites-notice.v1";

function defaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function createStorageNotice({ storage = defaultStorage() } = {}) {
  let seenInMemory = false;
  let sessionWarned = false;
  return {
    hasSeen() {
      if (seenInMemory) return true;
      try {
        return storage?.getItem(NOTICE_KEY) === "1";
      } catch {
        return false;
      }
    },
    markSeen() {
      seenInMemory = true;
      try {
        storage?.setItem(NOTICE_KEY, "1");
      } catch {
        // no storage: it only stays in memory
      }
    },
    /** "Only lasts this session" warning: true the first time per page load, false afterwards. */
    claimSessionWarning() {
      if (sessionWarned) return false;
      sessionWarned = true;
      return true;
    },
    /** Tests only: forgets the in-memory state. */
    reset() {
      seenInMemory = false;
      sessionWarned = false;
    },
  };
}

export const storageNotice = createStorageNotice();
