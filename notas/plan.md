# BOLO-209: Bolazo como logo e identidad

## Objetivo
Generar Bolazo desde una fuente única del repo y usarlo en web, iconos, OG, kit de RRSS y `docs/marca.md`.

## Decisiones
- JS, no Python: `scripts/marca/bolazo.mjs`, puro (devuelve cadenas SVG). Se porta el `gen.py` de referencia sin rediseñarlo.
- Colores en `tokens/brand.json` (DTCG, hex del ticket: crema, tinta, los 6 fondos y blanco). SIN sufijo `.tokens.json`:
  así `loadTokens` no los mete en el CSS (quedan ~160 B de presupuesto) ni en `/design`.
- PNG con el Chromium de Playwright, se commitean. Sin dependencias nuevas; no tocar umbrales ni presupuestos.
- Solo mascota y "Bolómetro": ningún artista, también fuera de la imagen OG actual (nombra uno).

## Pasos
1. `tokens/brand.json` + `scripts/marca/bolazo.mjs`: `char`, caras, brazos, manos, piernas, zapatillas, accesorios, escenas,
   filtro pegatina (`feMorphology` 16u, sombra (14,16)). Exporta al menos `logoSvg()`, `faviconSvg()` (solo cabeza,
   con contorno más grueso y menos detalle para 16 px), `perfilSvg()`, `sceneSvg(nombre)` y `ogSvg()`.
   Verificar: test de colores (solo los de brand.json).
2. Reescribir `scripts/generar-iconos.mjs` (Chromium en vez de sharp): escribe `web/public/logo.svg` y `favicon.svg`;
   PNG `favicon-16` (nuevo), `favicon-32`, `apple-touch-icon` 180 (opaco), `icon-192`, `icon-512`,
   `icon-maskable-512` (fondo a sangre, mascota dentro del 80 %) y `og-image.png` 1200x630.
   Anton: `@font-face` en base64 en la página y esperar `document.fonts.load` (como en `rrss-perfil.mjs`); en los SVG usar
   `font-family="Anton"` (no "A"). Script npm `marca:iconos`. Mirar los PNG (16, 32, 180, OG) con Read.
3. `web/index.html`: `<link>` de `favicon-16.png`. Cabecera: `<img src="/logo.svg" alt="" width height>` junto al wordmark
   dentro de `h1.wordmark-h1`, con nombre accesible sin cambios.
4. CSS mínimo en `web/src/styles.css` (capa `components`, unidades `em`, sin literales px/rem). Antes, borrar las reglas
   `.brand*` (líneas 43-50; confirmar con grep que nada las usa) para liberar presupuesto, y quitar sus líneas de
   `tests-js/tokens-baseline.json`. Verificar: `npm run build && npm run size` (CSS <= 15360 B); revisar 375 px
   (el nombre no se parte ni desborda).
5. `scripts/rrss-lanzamiento.mjs`: su `logo()` parsea el `logo.svg` viejo y se rompería; usar el módulo de marca.
6. `scripts/rrss-perfil.mjs`: `photoSvg` = `perfilSvg()` (gorro de pescador, púa, chicle), cabeza y accesorios dentro
   del círculo de recorte. Destacadas = escena + palabra en Anton, todo dentro del círculo central de 800 px:
   agenda=groupie, entradas=móvil/pase, rumores=de reojo, web=saludo; fondos planos de la paleta.
7. `docs/marca.md`: nombre, personalidad y tono (tuteo, gamberro sin faltar), reglas de dibujo, paleta, usos
   correctos/incorrectos, catálogo de escenas, cómo regenerar. Actualizar `rrss/perfil` README si describe el logo viejo.
8. `npm test`, `npm run lint`, `npm run format:check`, `npm run size`.

## Tests que lo demuestran
- `tests-js/marca.test.js` (nuevo): `logo.svg` y `favicon.svg` commiteados son iguales a la salida del módulo; colores
  solo de `brand.json`; sin `<script>` ni referencias externas; cada escena genera un SVG.
- `static-assets.test.js`: tamaños 16/32/180/512 y `favicon-16.png` referenciado y copiado a `dist/`.
- `rrss-perfil.test.js`: cambiar la aserción de "4 colores" por "solo paleta de marca"; tamaños iguales.
- `rrss-lanzamiento.test.js` sigue en verde (no meter hex literales en `plantillas.mjs`).
- Cabecera: el HTML tiene el `img` decorativo (`alt=""`) y el `h1` conserva su texto.

## Datos de internet
Ninguno; no hace falta `investigador`.

## Riesgos y dudas (opción conservadora)
- El programador necesita `gen.py` literal del orquestador. Si "móvil/pase", "reojo" o "saludo" no existen en él,
  se componen con sus mismas piezas, sin estilo nuevo.
- `theme_color`, `background_color`, tema de la web e iconos de navegación no cambian (el ticket no lo pide).
- Capturas del manifest (`web/public/screenshots/`): mostrarán la cabecera antigua. Regenerar con
  `node scripts/generar-capturas.mjs` si va sin problemas; si no, anotarlo en el PR.
- CI sin Chromium: los PNG commiteados se comprueban por medidas, no por contenido.
- 16 px: legibilidad solo comprobable a ojo. Rasterizado en Safari/dispositivos reales, sin verificar.
- `lighthouse` (no bloqueante): el SVG de cabecera debe ser ligero (objetivo < 10 KB).
