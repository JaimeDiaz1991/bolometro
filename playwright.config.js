// E2E de accesibilidad (BOLO-96): Chromium contra `wrangler dev --local` (Worker real + assets de dist/).
// BOLO-233: deterministas. El Worker lee los datos sintéticos de e2e/fixtures/data (no data/) y fija «hoy» con
// E2E_NOW (solo con host local, worker/test-clock.js); el navegador fija el reloj con el fixture `now` de
// e2e/helpers/test.js. Al terminar, global-teardown regenera worker/data-index.generated.js desde data/.
// No ejecutar `npm test`/`npm run build` a la vez: regeneran el índice y wrangler dev recargaría con datos reales.
import { defineConfig } from "@playwright/test";
import { FIXED_NOW } from "./e2e/fixtures/now.js";

// Puerto propio: nunca se reutiliza un `npm run dev` (8787) con datos reales
const PORT = 8788;
const BASE_URL = `http://localhost:${PORT}`;

const project = (name, viewport, colorScheme, extra = {}) => ({
  name,
  use: { browserName: "chromium", viewport, colorScheme, ...extra },
});

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  globalTeardown: "./e2e/global-teardown.js",
  use: {
    baseURL: BASE_URL,
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
    reducedMotion: "reduce",
    trace: "retain-on-failure",
    // BOLO-179: the service worker bypasses page.route; only offline.spec.js allows it
    serviceWorkers: "block",
  },
  projects: [
    project("desktop-light", { width: 1280, height: 800 }, "light"),
    project("desktop-dark", { width: 1280, height: 800 }, "dark"),
    project("mobile-light", { width: 390, height: 844 }, "light", { hasTouch: true, isMobile: true }),
    project("mobile-dark", { width: 390, height: 844 }, "dark", { hasTouch: true, isMobile: true }),
  ],
  webServer: {
    command: `npm run build && node scripts/build-data-index.mjs --data e2e/fixtures/data && npx wrangler dev --local --port ${PORT} --var E2E_NOW:${FIXED_NOW}`,
    url: `${BASE_URL}/api/styles`,
    // Never reuse: a leftover server could have real data or another clock (e2e/determinism.spec.js checks it)
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
