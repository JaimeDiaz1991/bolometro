// BOLO-179: with the network cut, last agenda on / and /en, and the offline page elsewhere.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./helpers/test.js";

test.use({ serviceWorkers: "allow" });

for (const [path, notice] of [["/", "Sin conexión"], ["/en", "You are offline"]]) {
  test(`saved agenda without network on ${path}`, async ({ page, context }) => {
    await page.goto(path);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise((done) => navigator.serviceWorker.addEventListener("controllerchange", done, { once: true }));
      }
    });
    await context.setOffline(true);
    await page.reload();
    // The notice only appears with the copy served by the service worker: it proves the network is really cut
    await expect(page.locator("#listing div.stale")).toContainText(notice);
    await expect(page.locator("li.concert").first()).toBeVisible();

    await page.goto("/bands/any-band");
    await expect(page.getByRole("heading", { name: "Sin conexión" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "You are offline" })).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations).toEqual([]);
  });
}

test("style filter without network shows the whole saved agenda", async ({ page, context }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((done) => navigator.serviceWorker.addEventListener("controllerchange", done, { once: true }));
    }
  });
  await context.setOffline(true);
  await page.goto("/?estilo=metal");
  await expect(page.locator("#listing div.stale")).toContainText("Sin conexión");
  await expect(page.locator("li.concert").first()).toBeVisible();
});
