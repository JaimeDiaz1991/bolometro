import { expect, test } from "@playwright/test";

// BOLO-176: the heart works on the server HTML even if the data never arrives
test("favorites work on the server HTML with the concerts API down, ES home and EN band", async ({ page, request }) => {
  const { concerts } = await (await request.get("/api/concerts")).json();
  const { slug } = concerts[0].band;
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
