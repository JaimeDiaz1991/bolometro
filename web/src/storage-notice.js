// "Saved on this device" notice (BOLO-46): shown once per browser. Without storage, once per page load.
export const NOTICE_KEY = "bolometro.favorites-notice.v1";

function defaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** `storage` is injectable for tests. Never throws. */
export function createStorageNotice({ storage = defaultStorage() } = {}) {
  let seen = false;
  return {
    hasSeen() {
      try {
        return seen || storage?.getItem(NOTICE_KEY) === "1";
      } catch {
        return seen;
      }
    },
    markSeen() {
      seen = true;
      try {
        storage?.setItem(NOTICE_KEY, "1");
      } catch {
        // quota or private mode: the in-memory flag is enough
      }
    },
  };
}

export const storageNotice = createStorageNotice();
