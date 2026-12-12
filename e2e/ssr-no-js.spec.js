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

// BOLO-175: GET filter form
test("home filters work without JS, ES and EN", async ({ page, request }) => {
  const { concerts } = await (await request.get("/api/concerts")).json();
  const city = concerts[0].area ?? concerts[0].city;
  const { styles } = await (await request.get("/api/styles")).json();
  const style = styles.find((s) => s.concerts > 0).slug;
  for (const [path, apply] of [["/", "Filtrar"], ["/en", "Filter"]]) {
    const send = () => page.getByRole("button", { name: apply, exact: true }).click();
    const rows = page.locator("#listing li.concert");
    await page.goto(path);
    const total = await rows.count();
    await page.locator('select[name="ciudad"]').selectOption(city);
    await send();
    await expect(page).toHaveURL(new RegExp(`[?&]ciudad=`));
    await expect(rows.first()).toBeVisible();
    const expected = await (await request.get(`/api/concerts?city=${encodeURIComponent(city)}`)).json();
    await expect(rows).toHaveCount(expected.concerts.length);
    expect(expected.concerts.length).toBeLessThanOrEqual(total);

    await page.goto(path);
    await page.locator('select[name="estilo"]').selectOption(style);
    await send();
    await expect(page.locator('select[name="estilo"]')).toHaveValue(style);
    await expect(rows.first()).toBeVisible();

    await page.locator('input[name="q"]').fill("zzzz-nada");
    await send();
    await expect(rows).toHaveCount(0);
    await expect(page.locator("#listing p.empty")).toBeVisible();
    await expect(page.locator("#listing form")).toBeVisible();
  }
});
