# Plan BOLO-113: responsive de escritorio

**Objetivo:** que la web aproveche el ancho en escritorio (2+ columnas, bandas a sangre) sin cambiar el móvil ni el orden del DOM.

## Hechos del código (`web/src/styles.css`)
- L31-37: `body` con `max-width: 40rem`; su fondo (papel + grano) ya cubre todo el lienzo.
- Lista: `ul.concerts` (contenedor) > `li.month-group` > `h2.month-heading` + `ul.month-concerts` > `li.concert`. La cabecera de mes está fuera del `ul` interno: ocupa toda la fila sin hacer nada.
- Las queries de 560px de `.concert` miden `.concerts`, no la columna: con 2 columnas hay que redefinir la fila.
- `.concerts` sin `.month-concerts` (ficha de concierto, skeleton) no debe cambiar.

## Pasos
1. Tokens en `tokens/size.tokens.json`: `page-max` (90rem), `page-gutter` (`clamp(1rem, 4vw, 3.5rem)`), `column-min` (28rem), `measure` (65ch). Verificar: `npm run build:tokens` genera las variables.
2. `body`: `max-width: var(--page-max)`; padding lateral `max(var(--page-gutter), var(--safe-left/right))`. Reescribir sin literales las líneas tocadas y quitarlas de `tests-js/tokens-baseline.json` (`node scripts/update-tokens-baseline.mjs`; solo puede encoger).
3. `.site-header`: hoy es flex en fila con wrap; forzar apilado (`flex-direction: column; align-items: stretch`) para que tira y wordmark no se junten en ancho.
4. A sangre (tira superior, barra `.filters`, pie `.build-info`): fondo y filete con `::before/::after` (o `border-image` con outset) hasta `calc(50% - 50vw)`, contenido en la rejilla, y `html { overflow-x: clip }` por la barra de scroll. No usar `clip-path` en `.filters` (recortaría el desplegable del buscador y el panel anclado). Los pseudo-elementos no deben capturar clics.
5. Lista, con `@container (min-width: 64rem)` y después del bloque de 560px:
   - `.month-concerts`: `display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--column-min)), 1fr))` + `column-gap`. Da 2 columnas a 1280/1440 y 3 a pantalla ancha; flujo por filas, Nº intacto.
   - Fila dentro de columna (~500-700px), solo `.month-concerts > .concert`: fila 1 = fecha | `.details` (resto); fila 2 = `.row-actions` | `.row-fixed`; `.date-block` ocupa las dos. Así el orden visual coincide con el DOM. `.row-actions` con `flex-wrap`.
6. Destacado `.featured`: en >=64rem columna de fecha más ancha (p. ej. `minmax(25%, auto) 1fr`), info a la derecha.
7. Paneles: ya tienen ancho propio (`--sheet-panel-width`, doble en fechas). Solo comprobar que anclados quedan alineados con el borde derecho de la rejilla; no tocar si es así.
8. Medida de lectura `max-width: var(--measure)`: `.band-bio`, textos de `privacy-view.js` y `accessibility-view.js` (añadir envoltorio o clase `.prose`), intro de `/sugerir` (`.feedback-form` ya limita a 32rem).
9. Revisar `/bands/:slug` (`.band-card`), `/festivals/:slug`, `/conciertos/:slug`, `/favorites`, `/metrics`, `/design`, directorio, mapa (`.map-svg` tiene `max-height: 70vh`: centrar y limitar ancho si queda raro), toast y aviso de analítica.

## Tests
- Nuevo `tests-js/desktop-layout-css.test.js`: sin `max-width: 40rem` en `body`; usa `--page-max`; existe `@container (min-width: 64rem)` con `.month-concerts` en `auto-fill`; sin `order`, `column-count` ni `grid-auto-flow: column` en la lista.
- Nuevo `e2e/desktop-layout.spec.js` (solo proyectos desktop):
  - 1440 y 1280: `#concerts` >= 80% del viewport; `grid-template-columns` de `.month-concerts` con >= 2 pistas; sin scroll horizontal; barra y pie llegan a los bordes.
  - 320 y 375: una columna, sin scroll horizontal (comprobar también rects de los elementos, porque `overflow-x: clip` lo ocultaría).
  - 768 y 1024: sin desbordes en las filas.
- Siguen verdes: `npm run check` (incluye `poster-row-css`, `cartel-base`, tokens) y `python3 -m pytest -q`.
- `npm run test:e2e` si hay Chromium instalado; si no, decirlo como pendiente (incluye `mobile-poster` y `filter-bar`).

## Datos de internet
No hacen falta.

## Riesgos y dudas
- Con padding lateral de 1rem, 320/375 queda igual; en tablet el margen sube hasta ~2.5rem (aceptado).
- A 1024px de viewport el contenedor mide menos de 64rem: una columna con la fila ancha actual (razonable).
- Por encima de ~1600px quedan franjas >10% por `page-max`; el criterio solo exige 1280/1440.
- Un mes con un solo concierto deja la otra columna vacía: es lo esperado.
- «Filetes a sangre»: se interpreta como tira, barra y pie; los de la cabecera de mes quedan en la rejilla.
- CLAUDE.md: añadir una línea sobre BOLO-113 al terminar.
