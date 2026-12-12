// E2E de accesibilidad (BOLO-96): Chromium contra `wrangler dev --local` (Worker real + assets de dist/).
import { defineConfig } from "@playwright/test";

const PORT = 8787;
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
    command: `npm run build && npx wrangler dev --local --port ${PORT}`,
    url: `${BASE_URL}/api/styles`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
