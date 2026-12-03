# Plan BOLO-21: identidad visual (título, iconos, logo)

## Objetivo
Dar a la web una identidad más cuidada: título con mejor formato, logo SVG propio en la cabecera (en lugar del emoji 🎸) y favicon/iconos regenerados con el mismo diseño, usando la paleta actual (acento #b93c0a, fondo #faf7f2, oscuro #14110f / #ff9a52).

## Estado actual
- `web/index.html`: `<h1><span class="brand"><span class="brand-logo" aria-hidden="true">🎸</span>Bolómetro</span><span data-i18n="heading">…</span></h1>`; título `Próximos conciertos de Itaca Band · Bolómetro` (i18n `pageTitle` en `web/src/locales/{es,en}.json`, aplicado en `i18n.js:76`).
- `web/public/`: favicon.svg (medidor semicircular sobre rect rojo), favicon-32, apple-touch-icon (180), icon-192/512, icon-maskable-512, og-image (1200x630), manifest.
- CSS `.brand` / `.brand-logo` en `web/src/styles.css` (líneas 44-47).
- Tests que tocan esto: `tests-js/header.test.js` (exige el emoji, hay que actualizarlo), `head-meta.test.js`, `static-assets.test.js` (tamaños PNG y archivos referenciados), `i18n.test.js`, `language-switcher.test.js`.

## Pasos
1. Diseñar el logo como SVG propio y único (`web/public/logo.svg`): medidor/bolómetro (arco + aguja) con barras de concierto/ecualizador, colores de la paleta. Que funcione en claro y oscuro (usar `currentColor` o variables solo si va inline; el archivo suelto usa colores fijos).
2. Cabecera: sustituir el emoji por el logo. Opción preferida: `<img class="brand-logo" src="/logo.svg" alt="" width="40" height="40">` (sin script inline, decorativo con `alt=""`). Reestructurar `.brand` como `inline-flex` con logo + nombre «Bolómetro» (más grande, `font-display`, peso 800), y el `h1` con el subtítulo traducido debajo, con jerarquía visual clara. Mantener un único `h1`, `class="brand"` y `data-i18n="heading"`. Sin `innerHTML`.
3. Regenerar `favicon.svg` con el nuevo diseño (legible a 16-32 px: formas gruesas y pocos detalles) y los PNG `favicon-32`, `apple-touch-icon` (180, sin transparencia, fondo sólido), `icon-192`, `icon-512`, `icon-maskable-512` (contenido dentro de la zona segura del 80%) y `og-image` (1200x630). Generarlos desde el SVG con una herramienta local (p. ej. `sharp` o `@resvg/resvg-js` en un script puntual en `scripts/`, o rsvg-convert/sips si existen). Mantener nombres y tamaños exactos. Si se añade una devDependency, actualizar `package.json` y el lockfile con `npm install`.
4. Título: mejorar formato manteniendo ES/EN en `es.json`/`en.json` (`pageTitle`), p. ej. `Bolómetro · Próximos conciertos de Itaca Band` (marca primero) y mismo orden en `og:title`/`twitter:title` de `index.html`, y en el `<title>` estático. Actualizar `name` del manifest de forma coherente. Revisar tests que comparen el título.
5. Añadir `<link rel="mask-icon">` no es necesario; sí confirmar `theme-color` y manifest `theme_color` coherentes (no cambiar los valores de `head-meta.test.js`: #faf7f2 / #14110f).
6. Tests: actualizar `header.test.js` (ya no emoji: comprobar `.brand-logo` con `src="/logo.svg"`, `alt=""`, `width`/`height`, y que existe el archivo); `static-assets.test.js`: añadir `logo.svg` a los archivos copiados a `dist`; `head-meta.test.js`: comprobar que el título de `index.html` empieza por «Bolómetro» y coincide con `es.json`; test en `i18n.test.js` o similar para que `pageTitle` ES/EN empiecen por la marca; CSS: `.brand-logo` con tamaño definido (evita salto de layout).
7. Verificar: `npm test`, `python3 -m pytest -q`, `npm run build` (comprobar `dist/logo.svg` y iconos), revisar a ojo los PNG generados y la cabecera en claro/oscuro y a 320 px de ancho (sin desbordes).

## Tests que demuestran que funciona
`npm test` (vitest) completo en verde, con header/head-meta/static-assets actualizados; `python3 -m pytest -q` en verde; `npm run build` OK.

## Datos externos
No hacen falta; no interviene el investigador.

## Riesgos / dudas
- Generar PNG sin dependencias nuevas: comprobar herramientas disponibles antes de añadir una devDependency; el CI usa `npm ci`, así que el lockfile debe quedar sincronizado.
- El logo como `<img>` no hereda el color del tema; usar colores que funcionen en ambos temas (fondo propio redondeado del icono, como el favicon actual).
- El cambio de orden del título afecta a tests existentes y a las previsualizaciones sociales (cachés de crawlers).
- Mantener contraste AA (`theme-contrast.test.js`) y el límite de 160 caracteres en la descripción.
