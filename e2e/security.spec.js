// Seguridad (BOLO-98): cabeceras y ausencia de violaciones de CSP. Solo `npm run test:e2e`.
// Para validar con la política aplicada, añadir `--var CSP_MODE:enforce` al comando de webServer de
// playwright.config.js (BOLO-233: el servidor de los e2e no se reutiliza; lleva datos de fixture y E2E_NOW).
import { test, expect } from "./helpers/test.js";
import { open, fixtureTargets, seedStorage } from "./helpers/page.js";

test("las cabeceras de seguridad salen en HTML, assets y API", async ({ request }) => {
  const html = await request.get("/");
  const asset = (await html.text()).match(/\/assets\/[^"]+\.js/)?.[0];
  expect(asset).toBeTruthy();
  for (const res of [html, await request.get(asset), await request.get("/api/concerts")]) {
    const h = res.headers();
    expect(h["content-security-policy"] ?? h["content-security-policy-report-only"]).toContain("script-src 'self'");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["strict-transport-security"]).toContain("max-age=");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  }
});

test("las rutas principales cargan sin violaciones de CSP ni errores de consola", async ({ page }) => {
  const targets = fixtureTargets();
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => {
    window.__csp = [];
    document.addEventListener("securitypolicyviolation", (e) => window.__csp.push(`${e.effectiveDirective} ${e.blockedURI}`));
  });
  await seedStorage(page, { favorites: [targets.band] });
  for (const path of ["/", `/bands/${targets.band}`, `/styles/${targets.style}`, `/conciertos/${targets.concert}`, "/favorites", "/accesibilidad", "/en"]) {
    await open(page, path);
    // el menu «⋯» (popover), el calendario y Compartir se ejercitan al menos una vez en la agenda
    if (path === "/") {
      const menu = page.locator(".actions-toggle, button[popovertarget]").first();
      if (await menu.count()) await menu.click();
    }
    expect(await page.evaluate(() => window.__csp), path).toEqual([]);
  }
  expect(errors.filter((e) => !/Report Only|report-only/i.test(e))).toEqual([]);
});
