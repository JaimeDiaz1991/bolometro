# Plan BOLO-92: Design tokens DTCG como fuente única

## Objetivo
Generar las custom properties de `web/src/styles.css` desde `tokens/*.tokens.json` (DTCG 2025.10, modos claro/oscuro) con un script propio, y ofrecer una página interna `/design`.

## Pasos (primera parte, talla acotada)
1. `tokens/*.tokens.json`: `color.tokens.json` (colores en oklch con `$type`, `$value`, `$description`; modo claro en `$value` y oscuro en `$extensions.mode.dark`), `size.tokens.json` (espaciado, radios), `type.tokens.json` (font-body, font-display), `effect.tokens.json` (sombras claro/oscuro, `duration`, `easing` solo si ya hay valores en uso). Verificable: el test de esquema lo valida.
2. Los ~33 valores actuales (líneas 12-26 de `styles.css`) se reproducen con los mismos nombres (`--bg`, `--space-1`...). Los hex se convierten a oklch; los nombres no cambian, así los componentes no se tocan.
3. `scripts/build-tokens.mjs` (sin dependencias): lee los tokens, resuelve alias `{grupo.token}` y escribe `web/src/tokens.generated.css` con `@layer tokens { :root {...} @media (prefers-color-scheme: dark) {...} }`. Se ignora en git y se genera en `npm run build:tokens`. Se engancha antes de `test`, `build` y `check`, como `build:data`.
4. `styles.css`: declara `@layer tokens, base, components;`, hace `@import` de lo generado (o lo enlaza desde `index.html`; sin nada inline por la CSP) y elimina el bloque `:root` manual.
5. Página `/design`: `web/src/design-view.js` (paleta, escalas de espaciado y radios, sombras y tipografía, con muestras que leen los tokens del JSON importado). Se añade ruta en `router.js`, `head.js` con noindex, `/design` en `isFrontRoute` y `run_worker_first` de `wrangler.jsonc`, metas noindex en `worker/seo.js`, fuera del sitemap y con `Disallow` en robots, siguiendo el patrón de `/accesibilidad`. Sin `innerHTML` con datos.
6. Actualizar CLAUDE.md y `docs/` con una nota breve y el procedimiento.

## Tests (vitest, `tests-js/`)
- `tokens-schema.test.js`: cada token tiene `$type` y `$value`, los colores son `oklch(...)`, no hay alias rotos y claro/oscuro cubren las mismas claves.
- `tokens-build.test.js`: el generador devuelve CSS con `@layer tokens`, todas las variables que usa `styles.css` están definidas y cambiar un token cambia la salida.
- `tokens-no-hardcode.test.js`: en `web/src/*.css` fuera del bloque generado no puede haber colores literales (`#hex`, `rgb(`, `hsl(`, `oklch(`) ni `px`/`rem` fuera de una lista de excepciones (`1px` en bordes, media queries). Parte de una lista permitida de líneas existentes y se va reduciendo.
- `design-view.test.js` (happy-dom) y un caso en el test del Worker/seo: `/design` responde 200, noindex y no sale en el sitemap.
- Además `npm run check` (lint, tipos, tests, build, CSP) debe pasar.

## Datos de internet
No hacen falta. El investigador no interviene.

## Riesgos y dudas
- Los hex actuales pasan a oklch con redondeo y puede haber diferencias de contraste mínimas. Hay que volver a comprobar AA (los tests de a11y/axe existentes).
- El soporte de `@layer` obliga a ordenar bien las capas. El CSS actual sin capa gana a una capa, así que `tokens` va primero.
- Hay colores y tamaños literales por todo `styles.css` (sombras, `rgba`, px). Migrarlos todos es lo que más gasto supone, así que el test usa una lista de excepciones (baseline) y no exige cero de golpe.
- El formato DTCG 2025.10 permite objetos de color (`colorSpace`, `components`), pero se usa la cadena oklch por sencillez. Se anota como decisión.
- Los modos claro/oscuro no existen en DTCG como tal y se modelan con `$extensions`. Esto es una convención propia.
- El test de e2e con navegador real no se ejecuta aquí.

## Pendiente (fuera de esta parte)
- Migrar todos los literales de color y tamaño de los componentes a tokens hasta dejar la lista de excepciones en cero.
- Tokens de duración y easing para las microinteracciones de BOLO-101.
- Modo oscuro manual (selector) y alto contraste.
- Exportar a otros formatos (JSON para el front, Style Dictionary 5 si hace falta).
- Documentación de uso en `/design` con contraste calculado y comprobación automática de pares AA.
