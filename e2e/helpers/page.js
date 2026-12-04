// Utilidades comunes: sembrar localStorage (consentimiento, favoritos), esperar a la ruta y descubrir slugs reales.
import { expect } from "@playwright/test";

const CONSENT_KEY = "bolometro.analytics-consent.v1"; // web/src/consent.js
const FAVORITES_KEY = "bolometro.favorites.v1"; // web/src/favorites.js

/** Antes de cargar: consentimiento decidido (para que el banner no tape nada) y favoritos opcionales. */
export async function seedStorage(page, { consent = "denied", favorites = [] } = {}) {
  await page.addInitScript(([cKey, cValue, fKey, slugs]) => {
    if (cValue) localStorage.setItem(cKey, cValue);
    if (slugs.length) localStorage.setItem(fKey, JSON.stringify({ v: 1, slugs }));
  }, [CONSENT_KEY, consent, FAVORITES_KEY, favorites]);
}

/** Va a la ruta y espera a que el listado deje de estar ocupado. */
export async function open(page, path) {
  await page.goto(path);
  await expect(page.locator("#listing")).toHaveAttribute("aria-busy", "false");
}

/** Slugs reales de la API (no se fijan datos): un grupo, un estilo y un concierto. */
export async function realTargets(request) {
  const bands = (await (await request.get("/api/bands")).json()).bands;
  const concerts = (await (await request.get("/api/concerts")).json()).concerts;
  const styles = (await (await request.get("/api/styles")).json()).styles;
  const withConcerts = concerts[0];
  return {
    band: withConcerts?.band?.slug ?? bands[0].slug,
    style: styles.find((s) => s.concerts > 0)?.slug ?? styles[0].slug,
    concert: withConcerts?.slug,
  };
}
