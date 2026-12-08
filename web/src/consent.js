// Analytics consent: opt-in, undecided by default. Only "granted" lets events leave the browser.
export const CONSENT_KEY = "bolometro.analytics-consent.v1";
export const VISITED_KEY = "bolometro.visited.v1";
// BOLO-97: version of the consent text. Whoever accepted before vitals existed (no version) keeps favorites analytics
// but does NOT send vitals until accepting again.
export const CONSENT_VERSION_KEY = "bolometro.analytics-consent-version.v1";
export const CONSENT_VERSION = "2";
export const SESSION_KEY = "bolometro.visit-sent.v1";
// Closing the notice means "not for now": ask again only after SNOOZE_DAYS
export const SNOOZE_KEY = "bolometro.analytics-snooze.v1";
export const SNOOZE_DAYS = 14;

function storage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** "granted" | "denied" | null (undecided, or storage unavailable). */
export function getConsent() {
  try {
    const value = storage()?.getItem(CONSENT_KEY);
    return value === "granted" || value === "denied" ? value : null;
  } catch {
    return null;
  }
}

export const hasConsent = () => getConsent() === "granted";

function storedVersion() {
  try {
    return storage()?.getItem(CONSENT_VERSION_KEY) ?? null;
  } catch {
    return null;
  }
}

/** Consent that also covers Web Vitals: granted with the current version. */
export const hasVitalsConsent = () => hasConsent() && storedVersion() === CONSENT_VERSION;

/** Accepted an older text (favorites only): the notice must be shown again to measure vitals. */
export const needsReconsent = () => hasConsent() && storedVersion() !== CONSENT_VERSION;

/** Saves the decision. Denying also forgets the "already visited" flag. Returns false if it could not be saved. */
export function setConsent(value) {
  if (value !== "granted" && value !== "denied") return false;
  try {
    const store = storage();
    if (!store) return false;
    store.setItem(CONSENT_KEY, value);
    if (value === "granted") store.setItem(CONSENT_VERSION_KEY, CONSENT_VERSION);
    else store.removeItem(CONSENT_VERSION_KEY);
    store.removeItem(SNOOZE_KEY);
    memorySnooze = 0;
    if (value === "denied") {
      store.removeItem(VISITED_KEY);
      try {
        sessionStorage.removeItem(SESSION_KEY);
      } catch {
        // ignored
      }
    }
    return true;
  } catch {
    return false;
  }
}

/** "Not for now": remembers when the notice was closed (no decision is stored). */
export const _resetSnoozeForTests = () => { memorySnooze = 0; };
let memorySnooze = 0; // when storage is unavailable, still do not ask again this session

export function snooze(now = Date.now()) {
  memorySnooze = now;
  try {
    storage()?.setItem(SNOOZE_KEY, String(now));
  } catch {
    // ignored
  }
}

/** True while the waiting time after closing the notice has not passed. */
export function isSnoozed(now = Date.now()) {
  let stored = 0;
  try {
    stored = Number(storage()?.getItem(SNOOZE_KEY)) || 0;
  } catch {
    // storage blocked: only the in-memory mark counts
  }
  try {
    const since = Math.max(stored, memorySnooze);
    return Number.isFinite(since) && since > 0 && now - since < SNOOZE_DAYS * 86400000 && now >= since;
  } catch {
    return false;
  }
}
