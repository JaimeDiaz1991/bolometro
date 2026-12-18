import { expect, test } from "./helpers/test.js";
import { fixtureTargets } from "./helpers/page.js";

// BOLO-176: the heart works on the server HTML even if the data never arrives
test("favorites work on the server HTML with the concerts API down, ES home and EN band", async ({ page }) => {
  const slug = fixtureTargets().band;
  await page.route("**/api/concerts*", (route) => route.abort());
  for (const [path, selector] of [["/", "li.concert button.fav"], [`/en/bands/${slug}`, ".band-card-head button.fav"]]) {
    await page.goto(path);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    const heart = page.locator(`#listing ${selector}`).first();
    await heart.click();
    await expect(heart).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await expect(heart).toHaveAttribute("aria-pressed", "true");
  }
});
