# Plan BOLO-14: pulido móvil, accesibilidad y metadatos

## Objetivo
Que la web sea cómoda y accesible en móvil (Lighthouse a11y >= 95, objetivos táctiles >= 44px), se pueda añadir a la pantalla de inicio y muestre vista previa al compartir el enlace.

## Estado actual (relevante)
- `web/index.html` solo tiene charset, viewport y title. Sin description, OG, favicon, manifest ni theme-color.
- `styles.css` ya pone `min-height/min-width: 44px` en botones, selects y enlaces de fuentes. Hay que auditar el resto (enlace «Entradas», botones del calendario, `.lang select`).
- `#listing` ya tiene `tabindex="-1"`, `aria-live` y `:focus-visible` global.
- El worker delega todo lo no `/api/` en `env.ASSETS`, así que los estáticos de `dist/` se sirven solos.
- `applyStaticTranslations` traduce `[data-i18n]` con textContent y `document.title`.

## Pasos
1. **Assets estáticos en `web/public/`** (Vite los copia a `dist/` en la raíz):
   `favicon.svg`, `favicon.ico` o `favicon-32.png`, `apple-touch-icon.png` (180x180), `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `og-image.png` (1200x630, PNG; los crawlers no aceptan SVG) y `manifest.webmanifest`. Usar los colores del tema (`--accent #b93c0a`, `--bg #faf7f2`) y el motivo de la guitarra/«Bolómetro». Se generan una vez con un script puntual (por ejemplo Python/Pillow o sharp) que NO queda en `src/`. Se commitean los binarios resultantes.
   Verificable: `npm run build` deja los archivos en `dist/`.
2. **`manifest.webmanifest`**: `name`, `short_name`, `start_url: "/"`, `scope`, `display: "standalone"`, `background_color`, `theme_color`, `lang: "es"`, `icons` (192, 512, maskable). Sin service worker (PWA ligera).
3. **`<head>` de `web/index.html`** (sin scripts inline):
   - `meta name="description"` (ES, estático para los crawlers).
   - `link rel="icon"` (svg y png), `apple-touch-icon`, `link rel="manifest"`.
   - `meta name="theme-color"` x2 con `media="(prefers-color-scheme: light|dark)"` (#faf7f2 / #14110f).
   - Open Graph: `og:type=website`, `og:site_name`, `og:title`, `og:description`, `og:url`, `og:image` (URL absoluta `https://bolometro.agentes-lab.workers.dev/og-image.png`), `og:image:width/height/alt`, `og:locale=es_ES`.
   - Twitter: `twitter:card=summary_large_image`, `twitter:title`, `twitter:description`, `twitter:image`, `twitter:image:alt`.
   - Las meta tags sociales quedan en español fijo (los crawlers no ejecutan JS). Solo `description` se mantiene sincronizada con el idioma (paso 5).
4. **Saltar al contenido**: primer hijo de `<body>`: `<a class="skip-link" href="#main" data-i18n="skipToContent">`. `<main id="main" tabindex="-1">`. CSS: oculto fuera de pantalla y visible al recibir foco (arriba, min-height 44px, contraste AA, con el `--focus` existente). Además, `<noscript>` ya existe; revisar que los landmarks sean correctos (`main`, `footer`, `h1` único, `label` del selector de idioma).
5. **i18n**: añadir a `es.json` y `en.json` (mismas claves y variables) `skipToContent`, `metaDescription`. En `applyStaticTranslations`, actualizar `meta[name=description]` con `t("metaDescription")` (con `setAttribute`, sin innerHTML). Revisar `aria-label`s existentes en render/calendar/share con lector de pantalla (nombres accesibles únicos por concierto, estados `aria-pressed/aria-current`, `aria-live` para el estado de compartir y el estado de carga).
6. **Táctil y móvil en CSS**: auditar todos los elementos interactivos (`a`, `button`, `select`) para >= 44x44px y separación entre ellos (gap >= 8px); `touch-action: manipulation`; `-webkit-text-size-adjust: 100%`; selects con `font-size >= 16px` (evita zoom en iOS); `padding` con `env(safe-area-inset-*)` (añadir `viewport-fit=cover` solo si se usa el safe-area); `@media (prefers-reduced-motion)` desactivando animaciones/transiciones del esqueleto; sin desbordamiento horizontal a 320px.
7. **Comprobación manual** (queda anotada en `notas/`, no es un test): Lighthouse móvil sobre `npm run build` + `wrangler dev`/preview. Debe dar accesibilidad >= 95 y PWA instalable sin errores del manifest. Pegar la puntuación en el comentario final del ticket.
8. Actualizar `CLAUDE.md` (Estructura: mencionar `web/public/`) si procede.

## Tests (vitest, en `tests-js/`)
Nuevo `tests-js/head-meta.test.js` (happy-dom, parsea `web/index.html` con `DOMParser`/`fs`):
- Existen description (no vacía, <= 160 caracteres), `theme-color` (claro y oscuro), `link[rel=icon]`, `apple-touch-icon`, `link[rel=manifest]`.
- OG completo: title, description, type, url, image con URL absoluta `https://`, alt. Twitter card `summary_large_image` con image.
- No hay `<script>` inline (todos con `src`) y no se usa `innerHTML` en `web/src` (comprobación simple).
- El primer elemento enfocable del body es el skip link con `href="#main"` y existe `#main`.

Nuevo `tests-js/static-assets.test.js`:
- Cada ruta referenciada en `index.html` y en el manifest (`/favicon...`, `/icon-*.png`, `/og-image.png`) existe en `web/public/`.
- El manifest es JSON válido con `name`, `short_name`, `start_url`, `display`, `icons` (192 y 512, `purpose` maskable), `theme_color` y `background_color` en hex.
- `og-image.png`: cabecera PNG y tamaño 1200x630 leído del IHDR.
- Build real: `resolveConfig`/`build` de Vite a un `outDir` temporal contiene esos archivos (similar a `build-config.test.js`).

Ampliar `tests-js/i18n.test.js`: `skipToContent` y `metaDescription` existen en ambos idiomas, y `applyStaticTranslations` actualiza `meta[name=description]` al cambiar el idioma.
Ampliar `tests-js/worker.test.js`: `/manifest.webmanifest`, `/og-image.png` y `/favicon.svg` se delegan en `env.ASSETS` (sin pasar por `/api`).
Opcional: test sobre `styles.css` (regex) que exija `.skip-link:focus` visible y `min-height: 44px` en la regla del skip link; ampliar `theme-contrast.test.js` con el skip link si usa colores nuevos.

Hay que mantener en verde los tests actuales (`english-code.test.js` exige código en inglés) y `python3 -m pytest -q`.

## Datos externos
No hacen falta; no interviene el investigador.

## Riesgos y dudas
- No hay herramienta fiable de generación de imágenes: el programador debe crear los PNG con Pillow, sharp o similar. Si no hay ninguna disponible, generarlos desde SVG con un script puntual. Si falla, dejar el fallo explícito en lugar de poner binarios falsos.
- `og:image` necesita URL absoluta y el dominio está fijado (`bolometro.agentes-lab.workers.dev`); si cambia el dominio habrá que actualizarlo. Las vistas previas no se pueden verificar sin publicar; se valida con los tests y se revisa tras el despliegue (cache de los crawlers).
- Lighthouse no corre en CI: la cifra >= 95 es una verificación manual. Los tests cubren solo las causas habituales (nombres accesibles, landmarks, contraste existente, tamaño táctil).
- Meta tags sociales en solo español: aceptable porque los crawlers no ejecutan JS; solo `description` se sincroniza con el idioma.
- Sin service worker: «añadir a la pantalla de inicio» funciona, pero no hay modo sin conexión (fuera de alcance).
