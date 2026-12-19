// BOLO-190: /rumores (npm run test:e2e). Data: e2e/fixtures/data/rumors.json (synthetic).
import { expect, test } from "./helpers/test.js";
import { FIXTURE_TARGETS } from "./fixtures/targets.js";

test("filtros por tipo y fiabilidad, historico plegado, sin scroll lateral a 375 px", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/rumores");
  await expect(page.locator(".rumor-list").first().locator(".rumor")).toHaveCount(2);
  await expect(page.locator("#rumors-history")).not.toHaveAttribute("open", "");
  await page.getByRole("button", { name: "Disco" }).click();
  await expect(page.locator("#rumors-count")).toHaveText("1 rumor activo");
  await expect(page.getByRole("button", { name: "Disco" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Lo publica un medio" }).click();
  await expect(page.locator("#rumors-none")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test("la ficha del grupo muestra «Se rumorea» sin tapar sus conciertos", async ({ page }) => {
  await page.goto(`/bands/${FIXTURE_TARGETS.band}`);
  await expect(page.getByRole("heading", { name: "Se rumorea" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Se rumorea" })).toBeVisible();
  await expect(page.locator("li.concert").first()).toBeVisible();
});
