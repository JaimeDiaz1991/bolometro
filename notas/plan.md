# Plan BOLO-66: navegación de vuelta a la portada

## Objetivo
Dar al sitio una cabecera con marca enlazada a «/», navegación principal «Conciertos» + «Mis favoritos» con `aria-current="page"`, y un `<h1>` que no se lea pegado a «Bolómetro».

## Estado actual
- `web/index.html`: `<nav class="site-nav">` solo con «Mis favoritos» (+ `#fav-count`); `<h1>` contiene `.brand` (logo + «Bolómetro») y `<span data-i18n="heading">`.
- `web/src/main.js`: `favLink` = `.site-nav a[href="/favorites"]`, `aria-current` solo en la ruta `favorites`.
- `web/src/head.js` (`applyHead`) escribe el título de ruta en `[data-i18n="heading"]` (el span). Hay que conservar ese selector.
- `web/src/styles.css`: `.brand` (flex, 2rem), `.brand-logo`, `.site-nav` (flex, justify end, enlaces min-height 44px, `[aria-current]` en negrita).
- Los enlaces con `data-link` los intercepta `router.js` (navegación SPA).

## Pasos
1. `web/index.html`: nueva cabecera dentro de `<main>`, antes del `<h1>`:
   - `<a class="brand" href="/" data-link>` con `<img class="brand-logo" src="/logo.svg" alt="" width="40" height="40">` y `<span class="brand-name">Bolómetro</span>`. El texto visible da el nombre accesible; el logo sigue decorativo (`alt=""`). Debe quedar FUERA del `<h1>`.
   - `<nav class="site-nav" aria-label="Bolómetro">` con `<a href="/" data-link data-i18n="homeLink">Conciertos</a>` y `<a href="/favorites" data-link data-i18n="favoritesLink">Mis favoritos</a><span id="fav-count"></span>`.
   - `<h1 data-i18n="heading">Próximos conciertos</h1>` (sin span ni marca dentro). `head.js` sigue funcionando sin cambios porque el selector es `[data-i18n="heading"]`.
   - Mantener el atributo exacto del `<img>` (lo comprueba `header.test.js`).
2. `web/src/locales/es.json` y `en.json`: añadir `homeLink` (es «Conciertos», en «Concerts»). Opcional: `brandHomeLabel` no hace falta; el texto visible basta (WCAG 2.5.3). `favoritesLink` ya existe.
3. `web/src/main.js`: sustituir `favLink` por la lista `.site-nav a[data-link]` y marcar `aria-current="page"` según la ruta:
   - `home` -> enlace `href="/"` de la nav; `favorites` -> `/favorites`; resto de rutas (band, style, notfound, metrics) -> ninguno (la ruta no es ni agenda ni favoritos). Quitar el atributo de los demás.
   - Opcional: el enlace de marca nunca lleva `aria-current` (evitar duplicado).
   - Revisar que `applyStaticTranslations` traduce `homeLink` y que el cambio de idioma lo repinta (ya recorre `data-i18n`).
4. `web/src/styles.css`: reponer lo que perdía el `.brand` dentro del h1: `a.brand { text-decoration: none; display:flex; min-height:44px; }`, foco visible (ya hay `:focus-visible` global). Cabecera con marca a la izquierda y nav a la derecha (`.site-header`, o mantener bloques apilados). `.site-nav` `justify-content` según diseño; `#fav-count` sin cambios. Comprobar contraste del color accent del enlace de marca (no subrayado pero claramente enlace por el logo; hover/focus con subrayado).
5. Foco tras navegar (`app.js` mueve el foco al `h1`): no cambia; el h1 sigue existiendo y tiene tabindex.
6. Docs: una línea en `CLAUDE.md` (sección Estructura, front) sobre cabecera/nav. Subida de `VERSION` no (la hace el despachador).

## Tests (vitest, `tests-js/`)
Ajustar:
- `tests-js/header.test.js`: «keeps the brand and the translated heading» sigue pasando (`class="brand"`, `data-i18n="heading"`); el regex del `<img>` no se toca.
Nuevos (en `header.test.js` o un nuevo `site-nav.test.js`):
- HTML estático: `a.brand` con `href="/"` y `data-link`; el `<h1>` no contiene `.brand` ni la imagen ni el texto «Bolómetro» (`h1.querySelector(".brand")` es null); hay un único `<h1>`.
- Nav tiene enlaces `/` y `/favorites` con `data-i18n` `homeLink`/`favoritesLink`; las claves `homeLink` existen en `es.json` y `en.json` (paridad de claves, hay ya un test de i18n que lo comprueba: verificar que no se rompe).
- Test de integración de `main.js`/función extraída: dado `route.name` home/favorites/band/style/notfound, `aria-current="page"` solo en el enlace correcto. Recomendado extraer una función pura/exportable `markCurrentNav(navRoot, route)` (p. ej. en `web/src/site-nav.js`) para poder testearla sin importar `main.js`.
- Clic en el enlace de marca desde `/bands/x` o `/favorites` navega a `/` (router con `data-link`), usando el helper `tests-js/helpers/favorites-e2e.js` (que monta `<h1>Bolometro</h1>`; no depende de la cabecera real).
- A11y: axe-core en happy-dom sobre el HTML de `index.html` (patrón de `favorites-a11y.test.js`), sin violaciones; nombre accesible del enlace de marca = «Bolómetro».
Tests existentes que mencionan h1: `app-routes`, `band-card`, `head`, `metrics-view`, `i18n`, `language-switcher`, `navigation-flow`, `favorites-a11y`, `head-meta` construyen su propio DOM de prueba (`<h1><span data-i18n="heading">`), así que NO dependen del `index.html` nuevo; no hay que tocarlos si `head.js` conserva el selector. `head-meta.test.js:67` (un solo h1) sí lee HTML real: debe seguir con 1 h1.
Ejecutar: `npm test` y `python3 -m pytest -q`.

## Datos externos
No hacen falta; no interviene el investigador.

## Worker / SEO
`worker/seo.js` inyecta title/meta sobre el HTML y no toca la cabecera (grep sin coincidencias de `brand`/`site-nav` en `worker/`); verificar con `npm test` que sus tests de HTML siguen verdes.

## Riesgos y dudas
- «Conciertos» vs «Agenda»: se propone «Conciertos» (en: «Concerts»); confirmar.
- En `/bands/:slug` y `/styles/:slug` ningún elemento de la nav está «actual»; es intencionado (la página actual no es una de las dos). Alternativa: marcar «Conciertos» como padre, pero `aria-current="page"` debería señalar solo la página exacta.
- Dos enlaces a «/» (marca y «Conciertos») son redundantes pero habituales; el de marca no lleva `aria-current`.
- Estilo móvil: con marca + 2 enlaces + contador puede desbordar; usar `flex-wrap` y revisar a 320 px.
- Sin JS (`noscript`), los enlaces funcionan como enlaces normales y el Worker sirve `index.html` en `/` y `/favorites`.
