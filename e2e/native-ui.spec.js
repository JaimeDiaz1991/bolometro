// HTML nativo (BOLO-93): menú «⋯» (popover) y diálogo de compartir con teclado real en Chromium.
import { test, expect } from "./helpers/test.js";
import { open, seedStorage } from "./helpers/page.js";

test("menú «⋯»: Enter abre, Tab recorre las opciones, Esc cierra y el foco vuelve al botón", async ({ page }) => {
  await seedStorage(page);
  await open(page, "/");
  const button = page.locator("button.more-actions").first();
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(button).toHaveAttribute("aria-expanded", "true");
  const panel = page.locator(`[id="${await button.getAttribute("aria-controls")}"]`);
  await expect(panel).toBeVisible();
  await page.keyboard.press("Tab");
  // En ancho «Entradas» (.menu-only-narrow) va oculto en el menú: el primer control es el primero visible
  await expect(panel.locator("a:visible, button:visible").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expect(panel).toBeHidden();
  await expect(button).toBeFocused();
});

test("el panel queda dentro de la ventana (anclado al botón)", async ({ page }) => {
  await seedStorage(page);
  await open(page, "/");
  const button = page.locator("button.more-actions").first();
  await button.click();
  const box = await page.locator(`[id="${await button.getAttribute("aria-controls")}"]`).boundingBox();
  const { width } = page.viewportSize();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
});

test("compartir sin navigator.share: abre el diálogo, copia con aviso interno, Esc devuelve el foco a «⋯»", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
  await page.addInitScript(() => { Object.defineProperty(navigator, "share", { value: undefined, configurable: true }); });
  await seedStorage(page);
  await open(page, "/");
  const button = page.locator("button.more-actions").first();
  await button.click();
  await page.locator("button.share").first().click();
  const dialog = page.locator("dialog.share-dialog[open]");
  await expect(dialog).toBeVisible();
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await dialog.locator(".share-copy").click();
  await expect(dialog.locator("[role=status]")).not.toBeEmpty();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(button).toBeFocused();
});
