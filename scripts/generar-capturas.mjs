// Genera las capturas del manifest (web/public/screenshots).
// Usa `sharp`, que llega como dependencia transitiva de wrangler/miniflare.
// Uso puntual (tras `npm run build`): node scripts/generar-capturas.mjs
// No abre servidor: cada petición del navegador la atiende el handler del Worker con los ficheros de dist/.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { extname, join } from "node:path";
import { chromium } from "@playwright/test";
import { runnerImport } from "vite";

// Vite resuelve los imports de JSON del Worker, que Node no admite sin atributos.
const { module: { default: worker } } = await runnerImport("./worker/index.js");
const sharp = createRequire(import.meta.url)("sharp");
const base = "http://bolometro.test";
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
const env = {
  ASSETS: {
    async fetch(request) {
      let file = join("dist", new URL(request.url).pathname);
      if (!existsSync(file) || statSync(file).isDirectory()) {
        if (extname(file)) return new Response(null, { status: 404 });
        file = "dist/index.html";
      }
      return new Response(readFileSync(file), { headers: { "content-type": TIPOS[extname(file)] ?? "application/octet-stream" } });
    },
  },
};
const OUT = "web/public/screenshots";
const formatos = {
  narrow: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  wide: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
};
const paginas = { agenda: "/", entradas: "/entradas" };

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
for (const [formato, opciones] of Object.entries(formatos)) {
  const context = await browser.newContext({ ...opciones, locale: "es-ES", reducedMotion: "reduce" });
  await context.route("**/*", async (route) => {
    const url = route.request().url();
    if (!url.startsWith(base)) return route.abort();
    const res = await worker.fetch(new Request(url), env, { waitUntil() {} });
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: Buffer.from(await res.arrayBuffer()) });
  });
  const page = await context.newPage();
  for (const [nombre, ruta] of Object.entries(paginas)) {
    await page.goto(base + ruta, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    const png = await sharp(await page.screenshot()).png({ palette: true }).toBuffer();
    writeFileSync(`${OUT}/${formato}-${nombre}.png`, png);
  }
  await context.close();
}
await browser.close();
