// BOLO-186: subscription to the sales calendar on mobile (375x667). Not part of `npm test`: `npm run test:e2e` (not run yet).
import { test, expect } from "@playwright/test";
import { open, seedStorage } from "./helpers/page.js";

test.describe("sales calendar subscription", () => {
  test.beforeEach(async ({ page }) => {
    await seedStorage(page);
    await page.setViewportSize({ width: 375, height: 667 });
  });

  test("/entradas: visible button, comfortable target, no overflow, href follows the city", async ({ page }) => {
    await open(page, "/entradas");
    const link = page.locator("a.subscribe-link").first();
    await link.scrollIntoViewIfNeeded();
    await expect(link).toBeVisible();
    expect((await link.boundingBox()).height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const select = page.locator("#sales-subscribe-city");
    if ((await select.count()) === 0) return; // no upcoming sales in the data
    const before = await link.getAttribute("href");
    expect(before).toMatch(/^webcal:\/\/.+\/ical\/entradas\.ics$/);
    const city = await select.locator("option").nth(1).getAttribute("value");
    await select.selectOption(city);
    expect(await link.getAttribute("href")).toContain(`city=${encodeURIComponent(city)}`);
  });
});
