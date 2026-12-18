// BOLO-233: canary. Fails fast if the server does not have the fixture data and the fixed clock, or the browser
// does not have the fixed clock (e.g. a leftover server with data/ or a spec that skips e2e/helpers/test.js).
import { expect, test } from "./helpers/test.js";
import { FIXED_NOW, FIXED_TODAY } from "./fixtures/now.js";
import { FIXTURE_BANDS, FIXTURE_TARGETS } from "./fixtures/targets.js";

test("the browser clock starts at FIXED_NOW", async ({ page }) => {
  await page.goto("/accesibilidad");
  const now = await page.evaluate(() => Date.now());
  expect(Math.abs(now - Date.parse(FIXED_NOW))).toBeLessThan(60_000);
});

test("the Worker serves the fixture data with today = FIXED_TODAY", async ({ request }) => {
  const body = await (await request.get("/api/concerts")).json();
  expect(body.today).toBe(FIXED_TODAY);
  const slugs = body.concerts.map((c) => c.slug);
  expect(slugs).toContain(FIXTURE_TARGETS.concert);
  expect(slugs).not.toContain(FIXTURE_TARGETS.pastConcert);
  const { bands } = await (await request.get("/api/bands")).json();
  expect(bands.map((b) => b.slug).sort()).toEqual(FIXTURE_BANDS);
});
