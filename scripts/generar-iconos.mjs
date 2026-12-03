// Genera los PNG de web/public a partir de web/public/favicon.svg.
// Uso puntual (no forma parte del build): node scripts/generar-iconos.mjs
// Usa `sharp`, que ya viene como dependencia transitiva de wrangler/miniflare.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const sharp = require("sharp");
const PUBLIC = "web/public";
const svg = readFileSync(join(PUBLIC, "favicon.svg"));
const FONDO = "#faf7f2";
const ACENTO = "#b93c0a";

const png = (nombre, buffer) => writeFileSync(join(PUBLIC, nombre), buffer);
const icono = (px) => sharp(svg, { density: Math.ceil((72 * px) / 100) * 2 }).resize(px, px);

png("favicon-32.png", await icono(32).png().toBuffer());
png("icon-192.png", await icono(192).png().toBuffer());
png("icon-512.png", await icono(512).png().toBuffer());

// iOS no admite transparencia: fondo sólido bajo el icono
png("apple-touch-icon.png", await icono(180).flatten({ background: ACENTO }).png().toBuffer());

// Maskable: fondo a sangre y el icono al 70 % (dentro de la zona segura del 80 %)
const interior = await icono(358).png().toBuffer();
png("icon-maskable-512.png", await sharp({ create: { width: 512, height: 512, channels: 3, background: ACENTO } })
  .composite([{ input: interior, gravity: "centre" }]).png().toBuffer());

// Imagen social 1200x630: icono + nombre y subtítulo
const logo = await icono(340).png().toBuffer();
const texto = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="700" height="340">
  <text x="0" y="170" font-family="Helvetica, Arial, sans-serif" font-size="110" font-weight="800" fill="${ACENTO}">Bolómetro</text>
  <text x="4" y="250" font-family="Helvetica, Arial, sans-serif" font-size="40" fill="#14110f">Próximos conciertos de Itaca Band</text>
</svg>`);
png("og-image.png", await sharp({ create: { width: 1200, height: 630, channels: 3, background: FONDO } })
  .composite([{ input: logo, left: 100, top: 145 }, { input: texto, left: 480, top: 145 }]).png().toBuffer());
console.log("Iconos generados en", PUBLIC);
