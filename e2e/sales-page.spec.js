// BOLO-151: agenda de ventas /entradas (npm run test:e2e). Conciertos con la forma de la API.
import { expect, test } from "@playwright/test";
import { expectNoSeriousViolations } from "./helpers/axe.js";

const concert = (slug, sale, day) => ({
  slug, band: { name: `Grupo ${slug}`, slug }, city: "Madrid", venue: `Sala ${slug}`, date: `2027-06-0${day}`, sale,
});
const FIXTURE = [concert("a", { on_sale_at: "2026-12-09T10:00" }, 1), concert("b", { on_sale_at: "2026-12-09T18:30" }, 2)];

const mock = (page, concerts) =>
  page.route("**/api/concerts*", (route) => route.fulfill({ json: { concerts, updated_on: "2026-12-08", sources: [] } }));

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-08T11:00:00Z") });
});

test("se llega desde la franja y muestra secciones por dia con hora", async ({ page }) => {
  await mock(page, FIXTURE);
  await page.goto("/");
  await page.locator(".strip-all").first().click();
  await expect(page).toHaveURL(/\/entradas$/);
  await expect(page.getByRole("heading", { level: 2 }).first()).toBeVisible();
  await expect(page.locator(".day-heading")).toHaveCount(1);
  await expect(page.locator(".sales-time").nth(1)).toHaveText("18:30");
});

test("con favoritos aparece el boton de calendario", async ({ page }) => {
  await mock(page, FIXTURE);
  await page.addInitScript(() => localStorage.setItem("bolometro.favorites.v1", JSON.stringify({ version: 2, bands: [{ id: "a", addedAt: "2026-12-01" }] })));
  await page.goto("/entradas");
  await expect(page.locator(".sales-calendar")).toHaveAttribute("href", /\/ical\/favorites\.ics\?g=a/);
});

test("sin ventas: vacio honesto con enlace a la agenda", async ({ page }) => {
  await mock(page, [concert("z", undefined, 1)]);
  await page.goto("/entradas");
  await expect(page.locator("#sales-empty")).toBeVisible();
  await expect(page.locator("#sales-empty a")).toHaveAttribute("href", "/");
});

test("axe en /entradas", async ({ page }, testInfo) => {
  await mock(page, FIXTURE);
  await page.goto("/entradas");
  await expect(page.locator(".sales-page")).toBeVisible();
  await expectNoSeriousViolations(page, testInfo);
});
