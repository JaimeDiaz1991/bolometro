// BOLO-148 (B): tickets block of the concert page at 375 px (npm run test:e2e). Fake clock; fixtures with the real API
// shape (band {name, slug}, valid dates with padStart, distinct dates and cities). The API response is intercepted;
// the URL uses a real slug so the Worker serves the page.
import { expect, test } from "@playwright/test";
import { expectNoSeriousViolations } from "./helpers/axe.js";
import { open, realTargets, seedStorage } from "./helpers/page.js";

const concert = (n, extra = {}) => ({
  slug: `grupo-${n}`, band: { name: `Grupo ${n}`, slug: `grupo-${n}` }, city: `Ciudad ${n}`, venue: `Sala ${n}`,
  date: `2027-06-${String(n + 1).padStart(2, "0")}`, time: "21:00", ticket_url: `https://tickets.example/${n}`,
  checked_on: "2026-12-09", price: { amount: 30, currency: "EUR" }, ...extra,
});
const CHANNELS = [
  { kind: "ticketer", name: "Ticketera", url: "https://www.ticketera.example/evento", note: null },
  { kind: "venue_web", name: "Web de la sala", url: "https://sala.example/entradas", note: null },
  { kind: "box_office", name: "Taquilla de la sala", url: null, note: "L-V 17:00-20:00" },
  { kind: "promoter", name: "Promotor", url: "https://promo.example/x", note: null },
];
const FICHAS = {
  venta: concert(1, {
    announced_on: "2026-12-01",
    sale: {
      on_sale_at: "2026-12-10T10:00", limit_per_person: 4, price_may_vary: true, channels: CHANNELS, checked_on: "2026-12-09",
      presales: [{ name: "Fan club", kind: "fan_club", starts_at: "2026-12-09T10:00", ends_at: "2026-12-10T09:30", limit_per_person: 4, url: "https://pre.example/1" }],
    },
  }),
  agotado: concert(2, { status: "sold_out", sale: { resale: { name: "Reventa oficial", url: "https://reventa.example/2" }, checked_on: "2026-12-09" } }),
  ultimas: concert(3, { ticket_check: { state: "ok", availability: "limited", checked_on: "2026-12-09", source: "https://tickets.example/3" } }),
};

let slug;
test.beforeEach(async ({ page, request }) => {
  slug = (await realTargets(request)).concert;
  await seedStorage(page);
  // 09:00 in Madrid (08:00 UTC): one hour before the general sale of "venta"
  await page.clock.install({ time: new Date("2026-12-10T08:00:00Z") });
  await page.setViewportSize({ width: 375, height: 800 });
});

async function ficha(page, name) {
  await page.route(`**/api/concerts/${slug}`, (route) => route.fulfill({ json: FICHAS[name] }));
  await open(page, `/conciertos/${slug}`);
  await expect(page.locator(".tickets-block")).toBeVisible();
}

test("375 px: block on top with action, price data, calendar and where to buy; no horizontal overflow", async ({ page }) => {
  await ficha(page, "venta");
  const block = page.locator(".tickets-block");
  await expect(block.locator("h2")).toHaveText("Entradas");
  await expect(page.locator("h2", { hasText: "Entradas" })).toHaveCount(1);
  await expect(block.locator(".sale-meta")).toContainText("Máx. 4 por persona");
  await expect(block.locator(".sale-meta")).toContainText("El precio puede cambiar según la demanda");
  await expect(block.locator(".sale-meta")).toContainText("Comprobado el");
  await expect(block.locator(".sale-timeline [aria-current=step]")).toHaveCount(1);
  await expect(block.locator(".sale-channel")).toHaveCount(4);
  await expect(block.locator(".sale-official-only")).toContainText("Solo vendedores oficiales");
  expect(await block.locator("a[href]").evaluateAll((as) => as.map((a) => a.href).filter((h) => !h.startsWith("https://")))).toEqual([]);
  // the main action is visible without scrolling much and is a large target
  const main = block.locator(".sale-main .sale-large");
  const box = await main.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.y).toBeLessThan(800);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test("375 px: the page repaints by itself at the key time, once and with no repeated block", async ({ page }) => {
  await ficha(page, "venta");
  const block = page.locator(".tickets-block");
  await expect(block.locator(".sale-state")).toContainText("Preventa abierta");
  await page.clock.fastForward("01:01:00"); // 10:01: general sale open
  await expect(block.locator(".sale-state")).toContainText("Entradas a la venta");
  await expect(block.locator(".sale-main a.tickets")).toHaveText("Entradas");
  await expect(page.locator(".tickets-block")).toHaveCount(1);
  await expect(page.locator("#filter-announcer")).toHaveText("1 concierto cambia de estado de venta");
});

test("375 px: sold out shows «Si se agota» with official resale and no other seller link", async ({ page }) => {
  await ficha(page, "agotado");
  const section = page.locator(".sale-soldout");
  await expect(section).toContainText("Si se agota");
  await expect(section.locator("a")).toHaveAttribute("href", "https://reventa.example/2");
  await expect(section.locator("button.sale-follow")).toHaveText("Seguir a Grupo 2");
  await expect(page.locator(".sale-where")).toHaveCount(0);
  expect(await page.locator("a[href='https://tickets.example/2']").count()).toBe(0);
});

test("375 px: last tickets also show «Si se agota» (without resale)", async ({ page }) => {
  await ficha(page, "ultimas");
  await expect(page.locator(".sale-soldout")).toBeVisible();
  await expect(page.locator(".sale-soldout a")).toHaveCount(0);
});

for (const name of Object.keys(FICHAS)) {
  test(`axe: ficha ${name} (light and dark by project)`, async ({ page }, testInfo) => {
    await ficha(page, name);
    await expectNoSeriousViolations(page, testInfo);
  });
}
