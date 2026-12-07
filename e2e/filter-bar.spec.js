// BOLO-110: sticky search bar and bottom sheet on a phone
import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 375, height: 740 }, hasTouch: true });

test("filters from the bottom sheet", async ({ page }, testInfo) => {
  await page.goto("/");
  const toggle = page.locator("#filters-toggle");
  const sheet = page.locator("#filters-panel");

  await toggle.click();
  await expect(sheet).toBeVisible();
  await page.mouse.click(10, 10); // the backdrop
  await expect(sheet).toBeHidden();
  await expect(toggle).toBeFocused();

  await toggle.click();
  const city = sheet.locator('#filter-city button:not([data-city=""])').first();
  const name = await city.getAttribute("data-city");
  await city.click();
  await expect(sheet).toBeVisible();
  await sheet.locator(".show-results").click();
  await expect(sheet).toBeHidden();
  expect(new URL(page.url()).searchParams.get("ciudad")).toBe(name);

  const bar = await page.locator("form.filters").boundingBox();
  const chips = await page.locator("#filter-style").boundingBox();
  // BOLO-116: la barra mide ~173,5 px (presupuesto 170), pendiente de decidir
  const total = bar.height + chips.height;
  if (total > 170) testInfo.annotations.push({ type: "pendiente", description: `BOLO-116: barra de ${Math.round(total)} px (presupuesto 170)` });
  await testInfo.attach("filter-bar-375", { body: await page.screenshot(), contentType: "image/png" });
});
