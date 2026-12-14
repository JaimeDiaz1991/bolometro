// Genera logo.svg, favicon.svg y los PNG de web/public desde scripts/marca/bolazo.mjs.
// Uso puntual (no forma parte del build): npm run marca:iconos
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { COLORS, faviconSvg, logoSvg, ogSvg } from "./marca/bolazo.mjs";

const PUBLIC = "web/public";
writeFileSync(join(PUBLIC, "logo.svg"), logoSvg());
writeFileSync(join(PUBLIC, "favicon.svg"), faviconSvg());

const font = readFileSync(join(PUBLIC, "fonts/anton-latin-400-normal.woff2"), "base64");
const head = `data:image/svg+xml;base64,${Buffer.from(faviconSvg()).toString("base64")}`;
const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });

async function png(file, width, height, body, transparent = false) {
  await page.setViewportSize({ width, height });
  await page.setContent(`<style>@font-face{font-family:Anton;src:url(data:font/woff2;base64,${font})}
body{margin:0;width:${width}px;height:${height}px;display:grid;place-items:center}img,svg{display:block}</style>${body}`);
  // Sin Anton el texto saldría con otra letra: mejor fallar.
  await page.evaluate(async () => {
    if ((await document.fonts.load("140px Anton")).length === 0) throw new Error("Anton did not load");
    await Promise.all([...document.images].map((img) => img.decode()));
  });
  await page.screenshot({ path: join(PUBLIC, file), omitBackground: transparent });
}

/** La cabeza a un tamaño relativo; con fondo para los iconos opacos. */
async function icon(file, size, scale = 1, background) {
  const side = Math.round(size * scale);
  const img = `<img src="${head}" width="${side}" height="${side}" alt="">`;
  const fill = background ? `<style>body{background:${background}}</style>` : "";
  await png(file, size, size, fill + img, !background);
}

await icon("favicon-16.png", 16);
await icon("favicon-32.png", 32);
// iOS no admite transparencia
await icon("apple-touch-icon.png", 180, 0.84, COLORS.naranja);
await icon("icon-192.png", 192, 0.84, COLORS.naranja);
await icon("icon-512.png", 512, 0.84, COLORS.naranja);
// Maskable: fondo a sangre y la cabeza dentro del círculo seguro del 80 %
await icon("icon-maskable-512.png", 512, 0.66, COLORS.naranja);
await png("og-image.png", 1200, 630, ogSvg());
await browser.close();
console.log("Iconos generados en", PUBLIC);
