// Utilidades comunes: sembrar localStorage (consentimiento, favoritos), esperar a la ruta y los slugs del fixture.
import { expect } from "@playwright/test";
import { FIXTURE_TARGETS } from "../fixtures/targets.js";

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

/** BOLO-233: slugs conocidos de e2e/fixtures/data (un grupo, un estilo con conciertos y el concierto de hoy). */
export function fixtureTargets() {
  return FIXTURE_TARGETS;
}
