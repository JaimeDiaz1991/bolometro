// BOLO-153: come back from a concert page keeping filters, scroll and focus. Not run in `npm test`: `npm run test:e2e`.
import { test, expect } from "@playwright/test";
import { open, seedStorage } from "./helpers/page.js";

test.describe("back to the agenda", () => {
  test.beforeEach(async ({ page }) => {
    await seedStorage(page);
    await page.setViewportSize({ width: 375, height: 667 });
  });

  for (const how of ["link", "browser back"]) {
    test(`${how}: same URL, scroll and focused row`, async ({ page }) => {
      await open(page, "/?venta=on_sale");
      const link = page.locator("li.concert a.concert-link").nth(5);
      await link.scrollIntoViewIfNeeded();
      const before = await page.evaluate(() => window.scrollY);
      const url = page.url();
      await link.click();
      await expect(page).toHaveURL(/\/conciertos\//);
      if (how === "link") await page.getByRole("link", { name: /Volver a la agenda/ }).click();
      else await page.goBack();
      await expect(page).toHaveURL(url);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before - 8);
      expect(await page.evaluate(() => window.scrollY)).toBeLessThan(before + 8);
      await expect(page.locator("li.concert a.concert-link").nth(5)).toBeFocused();
    });
  }
});
