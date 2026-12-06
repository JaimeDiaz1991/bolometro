# Plan BOLO-108 - Cartel 3/7: lista tipo cartel

## Objetivo
Sustituir el aspecto de la tarjeta compacta (BOLO-67) por una lista tipo cartel (cabecera de mes, filas numeradas, precio en troquel) sin perder funciones, accesibilidad ni CSP.

## Pasos (cada uno verificable con `npm test`, `npm run typecheck`, `npm run lint`)
1. Datos de vista (`web/src/view.js` o `render.js`): numero de fila `Nº 07` (indice dentro del mes, 2 digitos), recuento por mes («09 fechas», clave i18n con plural), precio corto (`desde 44 €`, `Intl.NumberFormat(lang, {style:"currency", currency:"EUR"})`; sin precio = «Precio por confirmar»). Test en `tests-js/view.test.js`.
2. Cabecera de mes en `groupByMonth` (`web/src/render.js`): `li.month-group` > `h2.month-heading` (antes h3; ajustar jerarquia: `h2.list-heading` pasa a visually-hidden o se conserva por encima, decidir sin romper tests de headings) con `span.month-name` (Anton), `span.month-year` (contorno; texto completo en el h2, nada `aria-hidden`), `span.month-count` en negativo, y filete doble por CSS (border 3px + pseudo 1px). Con un solo mes tambien usar la cabecera (el ticket lo pide agrupado por mes): revisar `tests-js/month-groups.test.js`.
3. Fila `concertItem` (`render.js`): `li.concert` con rejilla; hijos directos `.date-block` (Nº gris `.row-no`, `.date-day` Anton, `.date-weekday`), `.details` (grupo como `h3.band` Anton mayusculas con `a[data-link]` a la ficha; `.place` = `<strong>CIUDAD</strong> — sala · hora`; `.style-tag` con tinta de `style-tint.js`; `.price-short` solo movil), `.row-actions` (solo ancho: `.price-die` troquel o `.price-pending` borde discontinuo + boton Entradas/Ficha con la logica `ticketAction` y `ticket_check/ticket_note` ya existente) y `.row-fixed` (corazon `renderFavoriteButton` + menu ⋯). El corazon sale de `.band` y pasa a la 3ª/4ª columna; `favorite-button.js` solo necesita clase/tamano 48x48 (CSS) sin cambiar su API.
   Mantener: `time-pending`/«Hora por confirmar», `doors`, `concert--off` (cancelados/aplazados), `festival-tag`, `metroArea`, `notes`, `provenance`, `updated-on`, labels `next`/status. Nombres accesibles: aria-label empieza por el texto visible e incluye grupo, sala, ciudad y fecha completa con año (`labelParams`, claves i18n en `web/src/locales/{es,en}.json`; WCAG 2.5.3).
4. Menu ⋯ (`web/src/actions-menu.js`): en movil (<560px por container query no accesible desde JS; usar `matchMedia("(max-width: 559px)")` solo para elegir variante, o renderizar ambos y ocultar por CSS) el contenido sale como hoja inferior `dialog.sheet` (`initSheet/openSheet/closeSheet` de `native-ui.js`, BOLO-106) y en escritorio sigue el `ul[popover=auto]` anclado. Decision recomendada: un solo panel `ul[popover]` y, en movil, CSS que lo ancla abajo como hoja (evita duplicar DOM y ids); si el programador prefiere `dialog.sheet`, el boton usa `command="show-modal"` + fallback ya existente. En movil el menu incluye «Entradas» (item extra pasado desde `concertItem`, visible solo en movil via clase `.menu-only-narrow`; en ancho se oculta). Conservar `aria-expanded`/`aria-controls`, cierre al elegir y foco al boton.
5. CSS (`web/src/styles.css`, bloque propio «Cartel 3/7» sustituyendo reglas `.concert`/`.date-block`/`.concert-actions`/`.month-heading` de BOLO-67; sin style inline):
   - `.concerts { container-type: inline-size }` ya existe; `.concert` en rejilla `auto minmax(0,1fr) auto` (movil: fecha / info / corazon+⋯) y `@container (min-width: 560px)` 4 columnas (fecha / info / acciones / corazon+⋯); separador `border-bottom: 1px dashed`.
   - Mes: `font: Anton clamp(56px,10vw,128px)`, año `-webkit-text-stroke: 2px` + `color: transparent`, sticky con `top: var(--search-bar-h)`; definir `--search-bar-h` en la barra de busqueda (tokens, no literal) y mantenerla actualizada.
   - Dia `clamp(40px,9vw,64px)`; troquel: borde 3px + muesca con `mask` (radial-gradient); precio-pending borde `dashed`.
   - Objetivos tactiles 48px (corazon, ⋯, Entradas); fila <=~200px a 375px; sin scroll horizontal a 320px (`min-width:0`, `overflow-wrap:anywhere`).
   - Usar tokens existentes (`--step-*`, `--space-*`, `--paper/--ink/--red/--gray`, `tint-<estilo>`); no literales nuevos de color/tamano: ejecutar `tests-js/tokens-no-hardcode.test.js` (los `clamp()` pedidos pueden ir como tokens `--size-month`, `--size-day` en `tokens/*.tokens.json`). Respetar `reduced-motion`, modo oscuro (solo papel/tinta/rojo/gris).
6. i18n: nuevas claves ES/EN (`monthCount`, `rowNumber`, `priceFrom`, `moreActions…` si cambian). Test de paridad de locales ya existente.
7. Retirar CSS/JS muerto de BOLO-67 (ahorro de tamano: la tarjeta compacta anterior ~197px).

## Tests
- Actualizar: `tests-js/render.test.js`, `month-groups.test.js`, `actions-menu.test.js`, `favorite-button.test.js`, `favorites-a11y.test.js`, `favorites-e2e/edge/design.test.js`, `directions-render`, `share-render`, `add-to-calendar-render`, `calendar-render`, `filters-render`, `nearby-ui`, `festivals`, `view-transition` (selectores `.band`, `h3.month-heading`, `.price`, `.concert-actions`).
- Nuevos: `tests-js/poster-row.test.js` (estructura de fila, Nº, precio troquel/por confirmar, Entradas vs Ficha segun `ticket_check`/`ticket_note`, cancelado, hora por confirmar, festival, area metropolitana, h2 de mes con año/recuento, sin innerHTML), `tests-js/poster-row-css.test.js` (container query 560px, sticky con `--search-bar-h`, 48px, sin `style=` inline), nombres accesibles empiezan por el texto visible (axe en happy-dom, como `favorites-a11y`).
- e2e (`e2e/mobile-poster.spec.js`, Playwright, proyecto movil): abrir ⋯ en 375px (hoja inferior, Entradas dentro, Esc cierra), marcar favorito (aria-pressed), altura de fila <= ~200px, sin scroll horizontal a 320px, captura 375px en `notas/capturas/bolo-108-375.png`. Ampliar `e2e/target-size.spec.js` a 48px. No entran en `npm test`; correr `npm run test:e2e` si hay navegador.
- Final: `npm run check` y `python3 -m pytest -q` (no se toca Python).

## Datos
No hacen falta datos de internet; no se toca `data/`.

## Riesgos / dudas
- Container queries no son usables desde JS: la variante «Entradas en el menu» debe resolverse por CSS (clase oculta por contenedor) para no duplicar logica; cuidar que el item oculto no sea accesible (`display:none`).
- Jerarquia de encabezados: h2 por mes bajo `h2.list-heading`/h1; revisar axe `heading-order`.
- El grupo pasa a h3 dentro de `li`: el corazon deja de estar dentro de `.band`; tests y `view-transition` (nombres en la tarjeta) dependen de selectores.
- Sticky: `top` depende de la altura real de la barra de busqueda (puede cambiar con el layout BOLO-107); actualizarla con `ResizeObserver` fijando una custom property via `style.setProperty` (permitido por CSP, no es atributo inline).
- Mascara de la muesca (`mask`) necesita prefijo `-webkit-mask` en Safari; sin soporte, borde simple.
- Sin verificar en navegador real hasta correr e2e; documentar en CLAUDE.md (linea BOLO-108) al terminar.
