# Plan BOLO-153: Venta 10, volver sin perder el sitio, chips rápidos y vacíos útiles

Objetivo: al volver de una ficha la agenda recupera filtros, scroll y foco; chips rápidos de filtro bajo el buscador; y los vacíos explican qué filtros los causan y cómo quitarlos.

Sin datos reales: no hace falta `investigador`. Solo front (sin cambios en Worker ni en API).

## Paso 0. Arreglar `tests-js/sale-view.test.js` si falla en main
1. Ejecutar `npx vitest run tests-js/sale-view.test.js` antes de tocar nada. El fixture usa fechas fijas (`2026-12-10/11`, `NOW` en la línea 9) frente al reloj real (hoy 2026-12-12).
2. Si falla: `vi.useFakeTimers(); vi.setSystemTime(NOW)` en `beforeEach` y `vi.useRealTimers()` en `afterEach`. Mirar que `sale-clock` (setTimeout) siga funcionando con `vi.advanceTimersByTime`.
3. Aplicar el mismo patrón en los tests nuevos que dependan de «hoy» o de `saleState`.

## Paso 1. Volver sin perder el sitio
Archivos: `web/src/router.js`, `web/src/app.js`, `web/src/render.js` (`concertItem`, `.concert-link`), `web/src/view.js`/ficha, locales `es.json`/`en.json`, `web/src/styles.css`.
1. `router.js`:
   - `history.scrollRestoration = "manual"` en `startRouter` (restaurar al parar).
   - `saveScroll()`: `history.replaceState({ ...history.state, scrollY, focusId, origin: pathname+search }, "")`. Se llama en el click de `a[data-link]` antes de `navigate` y en `pagehide`/`visibilitychange`. `focusId` es el id/ancla de la fila (`anchors.get(c)`).
   - `navigate(path, { from })` guarda `{ origin: location.pathname + location.search }` en el `state` de la nueva entrada (`pushState({ origin }, "", path)`). Hoy pasa `null`.
   - `onPop`: pasa `history.state` al listener, `onRoute(route, { restore: history.state })`.
   - Exportar helpers puros `originOf(state)` (solo acepta rutas internas que empiecen por `/` y no por `//`; si no, `/`) y `restoreFrom(state)` -> `{ scrollY, focusId } | null`.
2. `app.js`: tras pintar la agenda en una navegación con `restore`, esperar al render de datos y hacer `window.scrollTo(0, scrollY)`, luego `container.querySelector('a.concert-link[href$=...]' o #anchor)?.focus({ preventScroll: true })`. Si la fila ya no existe, solo scroll. Los filtros ya viven en la URL, no hay que guardarlos aparte. Sin `restore` (clic nuevo): `scrollTo(0,0)` como hoy.
3. Ficha (`/conciertos/:slug`): enlace `a.back-link` «← Volver a la agenda» (`backToAgenda` en es/en) arriba, con `data-link` y `href = originOf(history.state)`. Entrada directa => `/`. Al ir con `data-link` y `navigate`, el resultado sería un push; mejor `click` -> `history.back()` si `state.origin` coincide con la entrada anterior, si no `navigate(origin)`. Más simple y verificable: siempre `navigate(origin, { restore })` usando la posición guardada en `state` (`originScroll`). Decisión: usar `history.back()` cuando hay `state.origin` (conserva scroll y foco por popstate) y `navigate("/")` si no.
4. Foco: restaurar con `preventScroll: true`; no cambiar el anillo de foco existente.
5. CSS: `.back-link` en `@layer components`, reutilizar clases/tokens de enlaces; 44 px con `pointer: coarse`. Reservar el presupuesto CSS (ver riesgos).

Tests (`tests-js/back-nav.test.js`, vitest + happy-dom):
- `navigate` guarda `origin` en `history.state`; `originOf` rechaza `//evil.com`, `javascript:` y valores no string.
- `startRouter` pone `scrollRestoration="manual"`; el click en una fila guarda `scrollY` y `focusId` con `replaceState`.
- `restoreFrom` devuelve `null` sin estado; al hacer popstate con estado se llama a `scrollTo` y se enfoca la fila sin scroll (`focus` con `{preventScroll:true}`).
- La ficha pinta `.back-link` con el `href` de los filtros de origen y `/` en entrada directa.

e2e `e2e/back-nav.spec.js` (escrito, sin ejecutar): filtrar, hacer scroll, abrir ficha, «Volver a la agenda» y atrás del navegador; comprobar que la URL, `scrollY` (tolerancia pocos px) y `document.activeElement` coinciden.

## Paso 2. Chips rápidos
Archivos: `web/src/filters.js`, nuevo `web/src/quick-chips.js` (puro + render), `web/src/filter-bar.js`, `web/src/render.js`, `web/src/shared/sale-state.ts` (solo lectura/uso), locales, `styles.css`.
1. `filters.js`: nuevo filtro opcional `venta` (`on_sale|soon|limited`) en `readFilters`, `writeFilters`, `hasFilters`, `sanitizeFilters` (valores desconocidos se limpian) y `filterConcerts(…, { venta }, favorites, now)`. La lógica de venta usa `saleState(saleInput(c), now)` (de `sale-state.ts`), nunca duplicada. Mapeo: `on_sale` = estados de entradas/preventa/inscripción abierta; `soon` = «a la venta pronto» (próxima fecha de venta/preventa); `limited` = «últimas entradas» (`ticket_check.availability === "limited"`). Comprobar los nombres exactos de los estados en `sale-state.ts` al implementar.
2. `quick-chips.js` (puro): `CHIPS = [weekend, on_sale, soon, limited, favorites]`; `weekendRange(today)` (viernes a domingo en Europe/Madrid vía `shared/dates.ts`; si hoy es sáb/dom, hoy-domingo); `chipToFilters(id, filters, ctx)` y `filtersToChips(filters, ctx)` (traducción chip <-> URL: `weekend` activo si `from/to` coinciden con el rango; `venta=...`; `fav=1`); `chipCounts(concerts, filters, ctx)` = recuento que daría el chip aplicado sobre los demás filtros activos (sin él).
   - Combinables entre sí: «Este finde» + «A la venta» + «Mis favoritos». Los tres chips de venta (`venta`) son un solo parámetro, así que son excluyentes entre sí (pulsar otro sustituye; decirlo en el plan de tests y en `aria`).
3. `filter-bar.js`: `renderQuickChips({ filters, concerts, update, now })` debajo del buscador pegajoso, `ul/div` con `role="group"` y `aria-label` «Filtros rápidos»; botones `aria-pressed`. Chip con recuento 0 y no activo: `disabled` mostrando «(0)». Chip activo nunca deshabilitado (para poder quitarlo). Cada chip muestra el recuento.
4. Contador «Filtros (N)»: sumar los chips activos sin duplicar si el mismo filtro ya cuenta (`from/to`, `fav`, `venta`). Revisar cómo calcula N hoy y centralizar en una función `activeFilterCount(filters)` testeada.
5. Anuncio: usar `#filter-announcer` existente (`changeLabel`/`announceCount`), sin región nueva.
6. CSS (en `components`, pocas reglas): una sola línea `display:flex; overflow-x:auto; scroll-snap-type:x proximity; scrollbar-width:none`; chips con `scroll-snap-align:start`, `min-height: var(--target)` bajo `pointer: coarse`; colores y espaciados con tokens existentes, sin literales (`tokens-no-hardcode`). Altura de la barra: comprobar `--search-bar-h` (e2e BOLO-158: barra de filtros móvil <= 170 px) y actualizarlo si crece.
7. Locales: `chipWeekend`, `chipOnSale`, `chipSoon`, `chipLimited`, `chipFavorites`, `quickFiltersLabel` en es y en.
8. Documentar `?venta=` en `CLAUDE.md` (estructura) y, si aplica, `docs/openapi.yaml` no cambia (es solo front).

Tests (`tests-js/quick-chips.test.js`, fake timers fijos):
- `weekendRange` para lunes, viernes, sábado y domingo (y cambio de mes).
- Traducción chip <-> URL: `chipToFilters`/`filtersToChips` ida y vuelta, `writeFilters`/`readFilters` con `venta`, valor inválido se descarta.
- Recuentos con un fixture pequeño (cada estado de venta); chip a 0 `disabled` con `(0)`; chip activo con 0 no `disabled`.
- Combinación (`weekend` + `fav`) y exclusión de los chips de venta entre sí.
- `activeFilterCount` incluye los chips.
- `aria-pressed` correcto; pulsar llama a `update` con los filtros esperados.

## Paso 3. Vacíos útiles
Archivos: `web/src/render.js` (`emptyText`, bloque `empty`), nuevo `web/src/empty-state.js` (puro: `activeFiltersList`, `removeFilter`, `culprits`, `nearestSales`), locales, `styles.css`.
1. `activeFiltersList(filters, ctx)` -> `[{ key, label }]` (ciudad, estilo, fechas, búsqueda, favoritos, cerca, venta, sin festivales) con el mismo etiquetado que `renderFilterTags`; `removeFilter(filters, key)` devuelve filtros sin esa clave.
2. «Qué filtros lo causan»: `culprits(concerts, filters)` marca cada filtro cuya retirada individual produce > 0 resultados (los demás se muestran igual como activos). Texto: «Ningún concierto con: Madrid, Metal, 12–14 dic» y resalta los culpables.
3. Bajo `.empty-title`: lista `ul.empty-filters` con un botón `Quitar "X"` por filtro activo (`type=button`, nombre accesible completo, devuelve foco a `#filters-toggle` o al siguiente botón). Se mantiene «Quitar todos» (`clearFilters`).
4. Si hay `from`: botón «Ampliar a todas las fechas» (quita `from/to`). Solo si hay `from`.
5. Si hay ventas próximas (de `view.concerts` completos, sin filtros, `saleState` de cada uno, `now` real): sección «Salen a la venta pronto» con los 3 más cercanos en el tiempo (`nearestSales(concerts, now, 3)`), cada uno con enlace a su ficha y fecha/hora de venta formateada con `format.js`. Sin ventas -> no pinta la sección.
6. Mantener el `<p>` de `emptyText` y la sugerencia de grupo en búsquedas. No usar `aria-live` (el anuncio ya pasa por `#filter-announcer`).
7. Locales: `removeFilter` (`Quitar «{{label}}»`; usar comillas del locale), `widenDates`, `emptyCulprits`, `emptySoonSales` en es/en.

Tests (`tests-js/empty-state.test.js`):
- Con 0 resultados cada botón «Quitar» llama a `update` con los filtros sin esa clave y el resto intacto (ciudad, estilo, fechas, q, fav, venta, near, festivales).
- «Ampliar a todas las fechas» solo con `from` y quita `from/to`.
- `culprits` marca solo los filtros que desbloquean resultados.
- `nearestSales`: máximo 3, orden por cercanía, ignora pasados y sin venta; con fake timers.
- Con resultados no aparece el bloque; los vacíos de grupo/estilo/favoritos conservan su texto.

## Verificación final
`npm run check` (lint + tipos + tests + build) y `npm run size` (CSS gzip <= 15360 B; JS <= 75200 B). `python3 -m pytest -q` no cambia. e2e `e2e/back-nav.spec.js` solo escrito.

## Riesgos y dudas
- Presupuesto CSS gzip casi agotado (~15,2 de 15,36 KB): reglas mínimas y reutilizar clases; si no cabe, sacar algo equivalente de `styles.css` en vez de subir el umbral de `lighthouserc.json`.
- Restaurar scroll con carga asíncrona: hay que esperar al listado pintado (la altura reservada `--vh-small` ayuda); la View Transition de tarjeta -> ficha no debe pelear con el scroll en popstate (sin `from`, camino normal).
- «Volver» con `history.back()` si la entrada anterior no es la agenda (p. ej. ficha -> ficha por relacionados): se valida con `origin`; si no coincide, `navigate(origin)`.
- Semántica de «Salen pronto» vs. «A la venta» depende de los estados de `sale-state.ts`/BOLO-144-145; confirmar nombres al implementar. «Este finde» con zona Europe/Madrid.
- Chips de venta excluyentes entre sí por usar un único `?venta=`; si el ticket los quiere combinables, habría que aceptar `venta=a,b` (decisión del orquestador).
- Foco y scroll sin verificar en navegador real (e2e sin ejecutar).
