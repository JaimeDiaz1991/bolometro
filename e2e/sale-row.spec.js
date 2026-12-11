// BOLO-148: the row of the agenda with the sale state (npm run test:e2e). Fake clock; fixtures with the real API shape
// (band {name, slug}, valid dates with padStart, distinct dates and cities so the concerts do not collapse).
import { expect, test } from "@playwright/test";
import { expectNoSeriousViolations } from "./helpers/axe.js";
import { open, seedStorage } from "./helpers/page.js";

const concert = (n, extra = {}) => ({
  slug: `grupo-${n}`, band: { name: `Grupo ${n}`, slug: `grupo-${n}` }, city: `Ciudad ${n}`, venue: `Sala ${n}`,
  date: `2027-06-${String(n + 1).padStart(2, "0")}`, time: "21:00", ticket_url: `https://tickets.example/${n}`, ...extra,
});
const FIXTURE = [
  concert(0), // the earliest one is shown as the featured block, not as a row
  concert(1), // no sale data: the reference row (what every row looked like before)
  concert(2, { sale: { on_sale_at: "2026-12-10T10:00" } }), // opens at 10:00 Madrid
  concert(3, { sale: { presales: [{ starts_at: "2026-12-09T10:00", ends_at: "2026-12-11T10:00", url: "https://pre.example/3" }] } }),
  concert(4, { status: "sold_out", sale: { resale: { name: "Reventa", url: "https://reventa.example/4" } } }),
  concert(5, { sale: { presales: [{ starts_at: "2027-01-10T10:00", registration_ends_at: "2026-12-12T22:00", registration_url: "https://reg.example/5" }] } }),
];
// BOLO-116: "do not make the row worse". Height at 375 px of every row of THIS fixture on main (v0.91.1), measured
// before the change (with the real data the same rows measure ~285 px: the 210 px budget is still pending).
const BASELINE_ROW_PX = 154;
const BASELINE_SOLD_OUT_PX = 185; // the same, with the sold-out status label (it already took a line on main)
// The stamp is ONE real line (nowrap + ellipsis): a row with a stamp grows by that line plus its gap, never more
const STAMP_GAP_PX = 12;

test.beforeEach(async ({ page }) => {
  await seedStorage(page);
  // 09:00 in Madrid (08:00 UTC): one hour before the sale of concert 2
  await page.clock.install({ time: new Date("2026-12-10T08:00:00Z") });
  await page.route("**/api/concerts*", (route) =>
    route.fulfill({ json: { concerts: FIXTURE, updated_on: "2026-12-09", sources: [] } }));
  await page.setViewportSize({ width: 375, height: 800 });
});

const rowOf = (page, n) => page.locator("li.concert", { hasText: `Ciudad ${n}` });

test("375 px: the row changes by itself at the sale time and announces it once", async ({ page }) => {
  await open(page, "/");
  const row = rowOf(page, 2);
  await expect(row.locator(".sale-stamp")).toContainText("10:00");
  await expect(row.locator(".sale-stamp")).not.toHaveAttribute("aria-live", /.+/);
  await expect(page.locator("#filter-announcer")).not.toContainText("estado de venta");
  await page.clock.fastForward("01:01:00");
  await expect(rowOf(page, 2).locator(".sale-stamp")).toHaveCount(0);
  await expect(rowOf(page, 2).locator("a.tickets")).toHaveCount(1);
  await expect(page.locator("#filter-announcer")).toHaveText("1 concierto cambia de estado de venta");
  // Nothing else changes later by itself: no repeated announcement
  await page.clock.fastForward("24:00:00");
  await expect(page.locator("#filter-announcer")).toHaveText("1 concierto cambia de estado de venta");
});

test("375 px: rows without a stamp keep their height and a stamp adds at most one line", async ({ page }, testInfo) => {
  await open(page, "/");
  const height = async (n) => (await rowOf(page, n).boundingBox()).height;
  const reference = await height(1);
  const withStamp = await height(2);
  const presale = await height(3);
  testInfo.annotations.push({ type: "altura", description: `fila sin venta ${Math.round(reference)} px, con sello ${Math.round(withStamp)} px, preventa ${Math.round(presale)} px, agotado ${Math.round(await height(4))} px` });
  expect(reference).toBeLessThanOrEqual(BASELINE_ROW_PX + 1);
  expect(await height(4)).toBeLessThanOrEqual(BASELINE_SOLD_OUT_PX + 1); // sold out: the status label already says it, no stamp
  // every stamp is a single line: its height is not above one line of its own font (1.7 is a generous line-height)
  const stamps = await page.locator("li.concert .sale-stamp").evaluateAll((nodes) =>
    nodes.map((n) => ({ height: n.getBoundingClientRect().height, line: parseFloat(getComputedStyle(n).fontSize) * 1.7, wrap: getComputedStyle(n).whiteSpace })));
  expect(stamps.length).toBeGreaterThan(0);
  for (const stamp of stamps) {
    expect(stamp.wrap).toBe("nowrap");
    expect(stamp.height).toBeLessThanOrEqual(stamp.line);
  }
  const stampHeight = stamps[0].height;
  expect(withStamp).toBeLessThanOrEqual(reference + stampHeight + STAMP_GAP_PX);
  expect(presale).toBeLessThanOrEqual(reference + stampHeight + STAMP_GAP_PX);
  if (reference > 210) testInfo.annotations.push({ type: "pendiente", description: `BOLO-116: fila de ${Math.round(reference)} px (presupuesto 210)` });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test("375 px: actions by state, one a.tickets per row, no reseller links and 44 px targets", async ({ page }) => {
  await open(page, "/");
  const hrefs = await page.locator("li.concert a[href^='http']").evaluateAll((links) => links.map((a) => a.getAttribute("href")));
  expect(hrefs).not.toContain("https://tickets.example/4"); // sold out: no seller link
  expect(hrefs).toContain("https://reventa.example/4");
  for (const n of [1, 3, 4, 5]) expect(await rowOf(page, n).locator("a.tickets").count()).toBeLessThanOrEqual(1);
  // Narrow rows hide .row-actions: the action lives in the menu (sheet)
  await rowOf(page, 3).locator("button.more-actions").click();
  const menuLink = page.locator(".actions-menu:popover-open a.menu-tickets");
  await expect(menuLink).toHaveText("Preventa");
  expect((await menuLink.boundingBox()).height).toBeGreaterThanOrEqual(44);
});

test("axe: list with rows of several states (light and dark by project)", async ({ page }, testInfo) => {
  await open(page, "/");
  await expectNoSeriousViolations(page, testInfo, "#listing");
});

test("wide screen: the main action is in the row", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, "/");
  await expect(rowOf(page, 3).locator(".row-actions a.tickets")).toHaveText("Preventa");
  await expect(rowOf(page, 2).locator(".row-actions button.remind")).toBeVisible();
});
