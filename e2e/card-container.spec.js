// BOLO-91: la tarjeta de concierto cambia de modo con su contenedor (container query), no con el viewport.
import { test, expect } from "@playwright/test";
import { open, seedStorage } from "./helpers/page.js";

test("tarjeta estrecha (375 px): compacta, con «⋯» y altura media baja", async ({ page }) => {
  await seedStorage(page);
  await page.setViewportSize({ width: 375, height: 800 });
  await open(page, "/");
  const cards = page.locator("#listing .concert");
  expect(await cards.count()).toBeGreaterThan(0);
  const heights = await cards.evaluateAll((els) => els.slice(0, 10).map((e) => e.getBoundingClientRect().height));
  const mean = heights.reduce((a, b) => a + b, 0) / heights.length;
  expect(mean).toBeLessThanOrEqual(255); // BOLO-91 baseline: ~242 px (with the BOLO-78 source line);
  const more = cards.first().locator("button.more-actions");
  await expect(more).toBeVisible();
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await expect(more).toHaveAttribute("aria-controls", /.+/);
  await more.click();
  await expect(more).toHaveAttribute("aria-expanded", "true");
  await expect(cards.first().locator(".actions-menu")).toBeVisible();
});

test("tarjeta ancha (1280 px): acciones visibles y sin «⋯»", async ({ page }) => {
  await seedStorage(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, "/");
  const first = page.locator("#listing .concert").first();
  await expect(first.locator("button.more-actions")).toBeHidden();
  await expect(first.locator(".actions-menu")).toBeVisible();
  await expect(first.locator(".share")).toBeVisible();
});
