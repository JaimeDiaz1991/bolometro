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

// BOLO-174: style, favorites and 404
test("style, favorites and 404, ES and EN, have content without JS", async ({ page, request }) => {
  const { styles } = await (await request.get("/api/styles")).json();
  const { slug } = styles.find((s) => s.concerts > 0);
  for (const prefix of ["", "/en"]) {
    await page.goto(`${prefix}/styles/${slug}`);
    await expect(page.locator("#listing li.concert").first()).toBeVisible();
    await page.goto(`${prefix}/favorites`);
    await expect(page.locator("#listing p.empty")).toBeVisible();
    const res = await page.goto(`${prefix}/ruta-inventada`);
    expect(res.status()).toBe(404);
    await expect(page.locator("#listing p.empty")).toBeVisible();
  }
});
