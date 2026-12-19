// BOLO-186: suscripcion al calendario de ventas (npm run test:e2e; sin ejecutar aun).
import { expect, test } from "./helpers/test.js";

const concert = (slug, city, day) => ({
  slug, band: { name: `Grupo ${slug}`, slug }, city, venue: `Sala ${slug}`, date: `2027-06-0${day}`, sale: { on_sale_at: `2026-12-1${day}T10:00` },
});
const FIXTURE = [concert("a", "Madrid", 1), concert("b", "Sevilla", 2)];

test.use({ now: "2026-12-08T11:00:00Z" });

test.beforeEach(async ({ page }) => {
  await page.route("**/api/concerts*", (route) =>
    route.fulfill({ json: { concerts: FIXTURE, updated_on: "2026-12-08", sources: [] } }));
});

test("movil: /entradas ofrece webcal y Google con la ciudad elegida", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/entradas");
  const link = page.getByRole("link", { name: "Suscribirme al calendario de ventas" });
  await expect(link).toBeVisible();
  expect((await link.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await expect(link).toHaveAttribute("href", /^webcal:\/\/.*\/ical\/entradas\.ics$/);
  await page.getByLabel("Ciudad del calendario").selectOption("Sevilla");
  await expect(link).toHaveAttribute("href", /entradas\.ics\?city=Sevilla$/);
  await expect(page.getByRole("link", { name: "Añadir a Google Calendar" })).toHaveAttribute("href", /calendar\.google\.com\/calendar\/u\/0\/r\?cid=webcal/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});
