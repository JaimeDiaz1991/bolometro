import { expect, test } from "@playwright/test";

// BOLO-173: without JavaScript the concerts are already in the HTML
test.use({ javaScriptEnabled: false });

test("home and band page, ES and EN, show concerts without JS", async ({ page, request }) => {
  const { concerts } = await (await request.get("/api/concerts")).json();
  const { slug } = concerts[0].band;
  for (const path of ["/", "/en", `/bands/${slug}`, `/en/bands/${slug}`]) {
    await page.goto(path);
    await expect(page.locator("#listing li.concert").first()).toBeVisible();
    await expect(page.locator("#listing li.concert a").first()).toBeVisible();
  }
});
