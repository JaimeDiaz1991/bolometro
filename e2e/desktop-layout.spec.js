// BOLO-113: layout across widths. Not part of `npm test`: `npm run test:e2e`.
import { test, expect } from "./helpers/test.js";
import { open, seedStorage } from "./helpers/page.js";

const measure = (page) =>
  page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const outside = [...document.querySelectorAll("#concerts .concert, #concerts .concert *, .site-header *, .filters > *")]
      .filter((node) => !node.closest("[popover], dialog, [role=listbox]"))
      // Clipped by an ancestor (e.g. the stale provenance line with ellipsis, BOLO-116): the ancestor is measured itself
      .filter((node) => {
        for (let up = node.parentElement; up && up !== document.body; up = up.parentElement) {
          if (["hidden", "clip"].includes(getComputedStyle(up).overflowX)) return false;
        }
        return true;
      })
      .filter((node) => {
        const r = node.getBoundingClientRect();
        return r.width > 1 && (r.right > width + 1 || r.left < -1);
      })
      .map((node) => node.className);
    // Descendants wider than their own row (columns hide this from the viewport check)
    const spill = [...document.querySelectorAll("#concerts .month-concerts > .concert")].filter((row) => row.scrollWidth > row.clientWidth + 1).length;
    const bleed = (selector) => {
      const node = document.querySelector(selector);
      const left = parseFloat(getComputedStyle(node, "::before").left);
      return Math.round(node.getBoundingClientRect().left + left);
    };
    return {
      width,
      list: document.querySelector("#concerts").getBoundingClientRect().width,
      columns: getComputedStyle(document.querySelector(".month-concerts")).gridTemplateColumns.split(" ").filter((t) => t.endsWith("px")).length,
      scroll: document.documentElement.scrollWidth,
      outside,
      spill,
      bar: bleed(".filters"),
      footer: bleed(".build-info"),
    };
  });

test.describe("desktop layout", () => {
  test.beforeEach(async ({ page }, info) => {
    test.skip(!info.project.name.startsWith("desktop"), "desktop projects only");
    await seedStorage(page);
  });

  for (const width of [320, 375, 768, 1024, 1280, 1440]) {
    test(`fits at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page, "/");
      await page.locator(".month-concerts > .concert").first().waitFor();
      const m = await measure(page);
      expect(m.outside).toEqual([]);
      expect(m.spill).toBe(0);
      expect(m.scroll).toBeLessThanOrEqual(m.width);
      if (width >= 1280) {
        expect(m.list).toBeGreaterThanOrEqual(width * 0.8);
        expect(m.columns).toBeGreaterThanOrEqual(2);
        expect(m.bar).toBeLessThanOrEqual(0);
        expect(m.footer).toBeLessThanOrEqual(0);
      } else {
        expect(m.columns).toBe(0);
      }
    });
  }
});
