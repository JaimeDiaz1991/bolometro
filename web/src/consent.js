// Analytics consent: opt-in, undecided by default. Only "granted" lets events leave the browser.
export const CONSENT_KEY = "bolometro.analytics-consent.v1";
export const VISITED_KEY = "bolometro.visited.v1";
export const SESSION_KEY = "bolometro.visit-sent.v1";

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

/** Saves the decision. Denying also forgets the "already visited" flag. Returns false if it could not be saved. */
export function setConsent(value) {
  if (value !== "granted" && value !== "denied") return false;
  try {
    const store = storage();
    if (!store) return false;
    store.setItem(CONSENT_KEY, value);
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
