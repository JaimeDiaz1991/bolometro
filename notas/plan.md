# BOLO-152 Venta 9: barra inferior móvil con «Entradas»

Objetivo: barra fija inferior en móvil (y los mismos 4 destinos en la cabecera en escritorio) con Agenda, Entradas, Favoritos y Buscar, accesible, sin CLS y sin tapar contenido.

## Hallazgos
- `/entradas` NO existe: ni en `web/src/router.js`, ni en `worker/index.js` (`isFrontRoute`, regex de `spa`), ni en `worker/seo.js` (`FIXED_PATHS`), ni en `head.js`. `STRIP_HREF = "/"` en `web/src/ticket-strip.js` (TODO).
- Nav actual: `nav.site-nav` en `web/index.html` dentro de `.topstrip` (Conciertos, Mis favoritos, Sugerir, `#fav-count`). `markCurrentNav` y `CURRENT_HREF` en `web/src/site-nav.js`. Contador de favoritos en `main.js` (`paintFavCount`).
- `--consent-h` lo fija `consent-banner.js`; `styles.css` ~l.308-311 (`body.consent-open`, `.toast`).

## Pasos
1. Ruta mínima `/entradas`: router (`name: "tickets"`), `head.js` (título/descr/canonical), `worker/index.js` (añadir a `isFrontRoute`, regex `spa` y `run_worker_first` en `wrangler.jsonc` si hace falta), `worker/seo.js` (`FIXED_PATHS`, metas; indexable, sitemap con hreflang). Test: `tests-js` del worker (sirve index.html con metas) y router.
2. Vista `web/src/tickets-view.js` simple: reutiliza `buildStrip`/`ticket-strip-view.js` (grupos urgent/soon/last/new, sin filtros) con h2 y vacío «Sin ventas próximas». Cambiar `STRIP_HREF` a `/entradas` (actualizar test existente de la franja).
3. Contador: función pura `salesThisWeek(concerts, now)` en `ticket-strip.js` o `shared/sale-state.ts` = preventas/inscripciones abiertas + aperturas en <=7 días, vía `saleState`. Test unitario con casos 0, 3, preventa abierta, apertura a 8 días.
4. Nav: reescribir `web/src/site-nav.js` para construir/actualizar UNA `nav.site-nav` (aria-label «Bolómetro») con 4 destinos `a[data-link]` icono SVG + texto: Agenda `/`, Entradas `/entradas` (`#sales-count`, texto visible con número y `visually-hidden` «3 ventas esta semana»; oculto con `hidden` si 0), Favoritos `/favorites` (mover `#fav-count`; mantener id), Buscar (botón/enlace a `/` que enfoca el buscador sticky, `#search-input` o el id real de `search-box.js`; si ya está en la agenda, solo foco + scrollIntoView). `CURRENT_HREF` añade `tickets: "/entradas"`. Buscar no lleva `aria-current`. Un solo nav en el DOM, reubicado por CSS (cabecera en escritorio, fijo abajo en móvil) para no duplicar landmarks.
5. `web/index.html`: sustituir el nav de `.topstrip` (quitar «Sugerir» de la franja) y mover «Sugerir un grupo» al pie (`#site-footer`, ver dónde lo pinta `main.js`; `/sugerir` ya enlazada desde buscador y pie, comprobar duplicado). `.topstrip` en móvil: solo marca (`.strip-tag`/wordmark) e idioma.
6. Iconos SVG propios en `web/public/icons/nav-{agenda,tickets,favorites,search}.svg` (o inline-free con `mask-image` en CSS; sin `style` inline ni SVG inline con atributos prohibidos por la CSP). Si se usan como `<img alt="">`, `aria-hidden`. Si se usan con `mask`, `currentColor`.
7. CSS en `web/src/styles.css`, capa `components`, solo tokens (añadir `--nav-h` = `target` 48px, mínimo 44) en `tokens/*.tokens.json` y `npm run build:tokens`; baseline `tokens-baseline.json` no debe crecer.
   - Móvil: `@media (pointer: coarse), (max-width: 35rem)` (el repo usa container queries a 560px; el nav está fuera de `main`, usar media query y comentar el porqué). `position: fixed; inset: auto 0 0; padding-bottom: env(safe-area-inset-bottom); z-index` por encima del contenido y por debajo de dialog/popover/sheet; grid 4 columnas, min-height 44px; foco con anillo único.
   - Reserva: `body { padding-bottom: calc(var(--nav-h) + env(safe-area-inset-bottom)) }` en móvil; `--consent-h`/toast/aviso analítica suman `--nav-h` (ajustar `consent-banner.js` línea 29 o el CSS para `bottom: calc(var(--nav-h) + ...)`), `scroll-padding-bottom` igual; `.toast` y `body.consent-open`.
   - Ocultar con teclado: nuevo `web/src/bottom-nav.js` con `visualViewport` (resize: si `innerHeight - vv.height > 150` pone `data-keyboard` en `documentElement`; CSS `[data-keyboard] .site-nav {display:none}` sin cambiar el padding del cuerpo para evitar CLS). Ocultar dentro de `dialog.sheet` abierto: `html:has(dialog.sheet[open]) .site-nav {visibility: hidden}` (el top layer ya lo tapa; asegurar con CSS). Nunca se oculta al scroll.
   - Escritorio: nav en la cabecera (en `.topstrip` o bajo la marca, ya dentro del layout de BOLO-113), con texto, sin iconos o con ellos pequeños; Buscar enfoca igual.
8. Locales `web/src/locales/{es,en}.json`: `navAgenda`, `navTickets`, `navFavorites`, `navSearch`, `navSalesWeek` (plural, «{{count}} ventas esta semana»), `navAriaLabel`; actualizar `homeLink`/`favoritesLink` si se reutilizan; `ticketsTitle`/`ticketsDescription`/`ticketsHeading`/`ticketsEmpty`. Paridad es/en (hay test de claves).
9. `main.js`: pintar `#sales-count` al cargar conciertos y en `sale-clock` (reutilizar el reloj existente, sin segundo temporizador); `markCurrentNav(nav, route)` con nueva ruta.

## Tests
- `tests-js/bottom-nav.test.js` (happy-dom): 4 destinos, orden, `aria-current` por ruta (home, tickets, favorites, ficha = ninguno), contador oculto con 0 y texto accesible con N, `#fav-count` se mantiene, Buscar enfoca el buscador, `data-keyboard` con visualViewport simulado, sin `style` inline (`no-unsafe-dom` pasa), localización `/en`.
- `tests-js/` router y worker para `/entradas` (200, noindex no, canonical, hreflang, sitemap); test de la vista de Entradas; ajustar test de `STRIP_HREF`.
- `tests-js/` axe (patrón `favorites-a11y.test.js`) con la nav en home, entradas y favoritos.
- Tests de tokens/CSS: `css-architecture`, `tokens-no-hardcode`; i18n parity.
- `e2e/bottom-nav.spec.js` (375x667, patrón de `mobile-poster.spec.js`; no corre en `npm test`): portada, `/entradas`, `/favorites`, ficha; último concierto/pie no tapado al hacer scroll al final (boundingBox del último elemento por encima del nav); con toast y aviso de analítica visibles no se solapan; con teclado (foco en el buscador, `visualViewport` reducido) nav no visible; CLS ~0; axe sin fallos.
- `npm run check` (lint, tipos, tests, build).

## Datos
No hacen falta datos reales ni investigador.

## Riesgos y dudas
- `/entradas` es un alcance nuevo: mínimo = vista con la franja reutilizada; ticket aparte para el listado completo. Confirmar que no choca con BOLO-150/151.
- Un solo nav reubicado por CSS frente a dos navs: el plan elige uno solo (evita landmarks duplicados y fallos de axe).
- `visualViewport` y safe-area no se pueden verificar en happy-dom: e2e Playwright sin ejecutar y sin verificar en dispositivo real (documentar en CLAUDE.md).
- Orden z-index frente a popover/toast/`dialog.sheet` y anclaje del menú ⋯ cerca del borde inferior (hoja inferior móvil ya existe; revisar que no la tape la nav).
- Altura de la nav debe estar reservada desde el primer pintado (CLS); el contador no cambia el ancho (columnas fijas).
- Actualizar CLAUDE.md (entrada «Venta 9») al terminar.
