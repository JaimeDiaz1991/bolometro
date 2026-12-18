// BOLO-111: date range sheet on a phone
import { expect, test } from "./helpers/test.js";

test.use({ viewport: { width: 375, height: 740 } });

test("shortcut, range across months and show results", async ({ page }, testInfo) => {
  await page.goto("/");
  await page.locator("#dates-toggle").click();
  await page.locator("#preset-weekend").click();
  await expect(page.locator("#preset-weekend")).toHaveAttribute("aria-pressed", "true");
  await page.locator("#preset-any").click();
  await page.locator(".picker-day:not([disabled])").first().click();
  await page.locator("#dates-next").click();
  await page.locator(".dates-month").nth(1).locator(".picker-day").nth(14).click();
  await testInfo.attach("dates-sheet", { body: await page.screenshot(), contentType: "image/png" });
  await page.locator("#dates-panel .show-results").click();
  await expect(page.locator("#dates-panel")).toBeHidden();
  await expect(page).toHaveURL(/from=.*&to=/);
});
