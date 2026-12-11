// BOLO-152: bottom nav on mobile (375x667). Not part of `npm test`: `npm run test:e2e`.
import { test, expect } from "@playwright/test";
import { expectNoSeriousViolations } from "./helpers/axe.js";
import { open, realTargets, seedStorage } from "./helpers/page.js";

const nav = (page) => page.locator("body > nav.site-nav");

test.describe("bottom nav", () => {
  test.beforeEach(async ({ page }) => {
    await seedStorage(page);
    await page.setViewportSize({ width: 375, height: 667 });
  });

  for (const [path, label] of [["/", "Agenda"], ["/entradas", "Entradas"], ["/favorites", "Favoritos"]]) {
    test(`${path}: fixed at the bottom, 4 targets of 44 px or more, current page marked, no serious a11y violations`, async ({ page }, testInfo) => {
      await open(page, path);
      const box = await nav(page).boundingBox();
      expect(box.y + box.height).toBeGreaterThan(660);
      for (const item of await nav(page).locator(".nav-item").all()) expect((await item.boundingBox()).height).toBeGreaterThanOrEqual(44);
      await expect(nav(page).locator(".nav-item")).toHaveCount(4);
      await expect(nav(page).locator('[aria-current="page"] .nav-label')).toHaveText(label);
      await expectNoSeriousViolations(page, testInfo);
    });
  }

  test("a concert page marks nothing", async ({ page, request }) => {
    const { concert } = await realTargets(request);
    await open(page, `/conciertos/${concert}`);
    await expect(nav(page).locator("[aria-current]")).toHaveCount(0);
  });

  test("the end of the page is not covered by the bar", async ({ page }) => {
    await open(page, "/");
    await page.locator("#site-footer").scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const footer = await page.locator("#site-footer").boundingBox();
    const bar = await nav(page).boundingBox();
    expect(footer.y + footer.height).toBeLessThanOrEqual(bar.y + 1);
  });

  test("the analytics notice stacks above the bar without overlapping it", async ({ page }) => {
    await page.addInitScript(() => localStorage.removeItem("bolometro.analytics-consent.v1"));
    await open(page, "/");
    await page.locator("button.fav").first().click();
    const banner = page.locator(".consent-banner");
    if (await banner.isVisible()) {
      const a = await banner.boundingBox();
      const b = await nav(page).boundingBox();
      expect(a.y + a.height).toBeLessThanOrEqual(b.y + 1);
    }
  });

  test("Search focuses the search box", async ({ page }) => {
    await open(page, "/entradas");
    await page.locator("#nav-search").click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('.search-box input[type="search"]')).toBeFocused();
  });

  test("the bar is hidden while the keyboard is open", async ({ page }) => {
    await open(page, "/");
    await page.evaluate(() => document.documentElement.setAttribute("data-keyboard", ""));
    await expect(nav(page)).toBeHidden();
  });

  test("no layout shift from the bar", async ({ page }) => {
    await open(page, "/");
    // Only shifts that involve the bar itself (the page's own CLS from the listing is not this test's business).
    const cls = await page.evaluate(() => new Promise((resolve) => {
      let total = 0;
      const bar = document.querySelector("body > nav.site-nav");
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (!e.hadRecentInput && e.sources.some((s) => s.node && (s.node === bar || bar.contains(s.node)))) total += e.value;
        }
      }).observe({ type: "layout-shift", buffered: true });
      setTimeout(() => resolve(total), 500);
    }));
    expect(cls).toBeLessThan(0.05);
  });
});
