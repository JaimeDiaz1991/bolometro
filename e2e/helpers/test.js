// BOLO-233: the `test` of every spec. Fixes the browser clock at FIXED_NOW (same instant as the Worker's E2E_NOW)
// before the page loads; time still runs from there, so timers and toasts work. `test.use({ now })` changes the
// instant (client only) and `now: null` leaves the real clock.
import { test as base, expect } from "@playwright/test";
import { FIXED_NOW } from "../fixtures/now.js";

export const test = base.extend({
  now: [FIXED_NOW, { option: true }],
  page: async ({ page, now }, use) => {
    if (now !== null) await page.clock.install({ time: new Date(now) });
    await use(page);
  },
});

export { expect };
