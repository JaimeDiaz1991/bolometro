// BOLO-150: franja de venta (npm run test:e2e). Los conciertos usan la forma de la API: band {name, slug}.
import { expect, test } from "./helpers/test.js";

const concert = (slug, sale, day) => ({
  slug, band: { name: `Grupo ${slug}`, slug }, city: "Madrid", venue: `Sala ${slug}`, date: `2027-06-0${day}`, sale,
});
const FIXTURE = ["a", "b", "c"].map((s, i) => concert(s, { on_sale_at: `2026-12-${String(9 + i).padStart(2, "0")}T10:00` }, i + 1));

// Client only (the concerts API is intercepted): two days before the default FIXED_NOW
test.use({ now: "2026-12-08T11:00:00Z" });

test.beforeEach(async ({ page }) => {
  await page.route("**/api/concerts*", (route) =>
    route.fulfill({ json: { concerts: FIXTURE, updated_on: "2026-12-08", sources: [] } }));
});

test("movil: carrusel con snap, la 2.a tarjeta asoma y sin scroll de pagina", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/");
  const list = page.locator(".strip-list").first();
  await expect(list).toBeVisible();
  expect(await list.evaluate((n) => getComputedStyle(n).scrollSnapType)).toContain("x mandatory");
  const left = await page.locator(".strip-card").nth(1).evaluate((n) => n.getBoundingClientRect().left);
  expect(left).toBeLessThan(375);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  const box = await page.locator(".strip-action").first().boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
});

test("escritorio: rejilla de 2-3 columnas y sin scroll horizontal", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  const list = page.locator(".strip-list").first();
  expect(await list.evaluate((n) => getComputedStyle(n).display)).toBe("grid");
  const cols = await list.evaluate((n) => getComputedStyle(n).gridTemplateColumns.split(" ").length);
  expect(cols).toBeGreaterThanOrEqual(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test("desaparece con filtros", async ({ page }) => {
  await page.goto("/?q=grupo");
  await expect(page.locator(".ticket-strip")).toHaveCount(0);
});
