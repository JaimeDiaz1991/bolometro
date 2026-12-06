// axe (WCAG 2.2 AA) sobre las rutas clave. Falla con violaciones serious/critical.
import { test, expect } from "@playwright/test";
import { expectNoSeriousViolations } from "./helpers/axe.js";
import { open, realTargets, seedStorage } from "./helpers/page.js";

const routes = (t) => [
  ["home", "/"],
  ["band", `/bands/${t.band}`],
  ["style", `/styles/${t.style}`],
  ["favorites", "/favorites"],
  ["concert", `/conciertos/${t.concert}`],
  ["accessibility", "/accesibilidad"],
];

for (const [name, index] of [["home", 0], ["band", 1], ["style", 2], ["favorites", 3], ["concert", 4], ["accessibility", 5]]) {
  test(`axe: ${name}`, async ({ page, request }, testInfo) => {
    const targets = await realTargets(request);
    const [, path] = routes(targets)[index];
    await seedStorage(page, { favorites: [targets.band] });
    await open(page, path);
    await expectNoSeriousViolations(page, testInfo);
  });
}

test("axe: home with the consent notice visible (after the first favorite)", async ({ page }, testInfo) => {
  await seedStorage(page, { consent: null });
  await open(page, "/");
  await expect(page.locator(".consent-banner")).toHaveCount(0); // no sale al cargar
  await page.locator("button.fav").first().click(); // primer favorito
  await expect(page.locator(".consent-banner")).toBeVisible();
  await expectNoSeriousViolations(page, testInfo);
});

test("axe: home in English", async ({ page }, testInfo) => {
  await seedStorage(page);
  await open(page, "/");
  await page.locator("#lang-switch button[data-lang=en]").click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expectNoSeriousViolations(page, testInfo);
});
