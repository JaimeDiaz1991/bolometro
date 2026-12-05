# Plan BOLO-69: Calendario, mes vacío con salto al mes con conciertos

## Objetivo
En un mes sin conciertos, el calendario muestra «Sin conciertos este mes» con botones para saltar al mes anterior y/o siguiente que tenga conciertos, manteniendo las flechas ‹ › (que siguen yendo mes a mes). Solo front.

## Código existente (investigado)
- `web/src/calendar.js`: lógica pura (`initialMonth`, `addMonths`, `buildMonthGrid`, `monthLabel`, `monthTitle`). `buildMonthGrid` ignora conciertos con `dateConfirmed === false`; el salto debe usar el mismo criterio.
- `web/src/calendar-render.js`: `mountCalendar` pinta nav (`buildParts`: prev/next con `move`), `h2.month-title` aria-live, tabla y `div.day-detail`. Hoy, si `shown.size === 0`, pone `<p class="hint">` con `t("noConcertsThisMonth")`.
- Locales `web/src/locales/{es,en}.json`: claves `prevMonth`, `nextMonth`, `selectDay`, `noConcertsThisMonth` (líneas 18-26).
- Estilos: `.hint` en `web/src/styles.css:167`, `.nav` y `.month-header` cerca de la línea 143.
- Tests: `tests-js/calendar.test.js` (puro), `tests-js/calendar-render.test.js` (DOM, happy-dom), `tests-js/day-filter.test.js`.

## Pasos (tests primero)
1. Tests puros en `tests-js/calendar.test.js` para `adjacentConcertMonth(concerts, month, direction)` (direction -1 o 1). Casos:
   - abril 2027 hacia delante devuelve noviembre 2027, con conciertos en feb, mar, abr, nov y dic.
   - hacia atrás desde noviembre devuelve abril.
   - cruza el año.
   - sin más meses devuelve `null`.
   - ignora fechas inválidas y `dateConfirmed === false`.
   - el propio mes no cuenta (busca estrictamente antes o después).
   - lista vacía o `undefined` devuelve `null`.
2. Implementar `adjacentConcertMonth` en `web/src/calendar.js`. Debe ser puro: convertir las fechas válidas a mes (`monthOf`), deduplicar, y elegir el mayor menor que el mes dado o el menor mayor. Comparar por `year*12+month`.
3. Tests de DOM en `tests-js/calendar-render.test.js`:
   - Mes vacío intermedio (usar datos con feb y nov de 2027; ir a mayo): `.day-detail` contiene el texto «sin conciertos» y dos `button[data-jump]`, `prev` y `next`.
   - El texto del botón incluye el mes destino, p. ej. «Siguiente con conciertos: noviembre de 2027 →». El `aria-label` es igual o empieza por el texto visible (WCAG 2.5.3).
   - Pulsar el botón cambia `.month-title` al mes destino, pinta el día con concierto y mueve el foco a un elemento que exista (nav del mismo sentido).
   - Antes del primer concierto solo hay botón «siguiente». Después del último solo hay «anterior».
   - Mes con conciertos: no hay botones de salto y se mantiene el hint `selectDay`.
   - Ajustar el test existente de la línea 84: ya no es `toBe(es.noConcertsThisMonth)`, pasa a `toContain` y comprueba que existe el botón de salto.
   - Idioma EN: mismos casos con `setLanguage("en")` y texto en inglés.
   - Las flechas ‹ › siguen moviendo un solo mes y su `aria-label` sigue nombrando el mes destino (no cambia).
4. i18n en `es.json` y `en.json` (mismas claves en ambos; hay un test de paridad de locales, comprobar que pasa):
   - `noConcertsThisMonth` se mantiene.
   - `jumpPrevConcerts`: «Anterior con conciertos: {{month}}» / «Previous month with concerts: {{month}}».
   - `jumpNextConcerts`: «Siguiente con conciertos: {{month}} →» / «Next month with concerts: {{month}} →». La flecha puede ir fuera de la clave con `aria-hidden` en un `span`. Así el nombre accesible no lleva el símbolo.
   - Usar `monthLabel(mes, locale)` (minúscula, «noviembre de 2027») para el nombre del mes.
5. Implementar en `web/src/calendar-render.js`:
   - Si `shown.size === 0` y no hay día seleccionado, calcular `adjacentConcertMonth(valid, state.month, -1|1)` y construir en `.day-detail` un `<p class="hint">` con el texto, seguido de un `<div class="month-jump">` con `<button type="button" class="link-button" data-jump="prev|next">`. Todo con `el()` y `textContent`. Sin `innerHTML` y sin estilos inline.
   - Al pulsar: `state.month = destino; ctx.paint();` y foco en `button[data-nav=...]` del mismo sentido (igual que `move`). El título aria-live anuncia el mes nuevo.
   - Las flechas no cambian. El comportamiento de `selectedDate` se mantiene (se limpia al salir del mes).
6. CSS en `web/src/styles.css`: `.month-jump` (flex, wrap, gap) y `.link-button` (botón con aspecto de enlace, foco visible, objetivo táctil >= 44 px en móvil, colores con contraste AA en claro y oscuro). Reutilizar variables existentes. Sin `style` inline por la CSP.
7. Comprobar que `tests-js/no-unsafe-dom.test.js`, `day-filter`, `home-bands-filters`, `filters-render` y los de a11y siguen pasando. Ejecutar `npm run check` y, si es posible, `npm run test:e2e` por axe.
8. Actualizar `CLAUDE.md`, línea «Calendario (BOLO-52)», con una frase: en mes vacío, botones de salto al mes anterior/siguiente con conciertos (BOLO-69).

## Tests que demuestran que funciona
- `tests-js/calendar.test.js` (nuevo `adjacentConcertMonth`).
- `tests-js/calendar-render.test.js` (mes vacío, saltos, extremos, EN, accesibilidad).
- `npm test` completo, `npm run lint`, `npm run typecheck`.

## Datos
No hacen falta datos reales ni investigador. Los tests usan fixtures sintéticos.

## Riesgos y dudas
- Alternativa descartada por ahora (más trabajo): mini tira de meses con puntos o contadores. Se puede proponer como seguimiento si el ticket lo pide. Tampoco se hace que las flechas salten meses vacíos, porque rompe la expectativa «mes a mes» y complica el nombre accesible.
- Foco tras el salto: si se mueve al botón nav, el usuario de teclado sigue en la cabecera. Es coherente con el `move` actual.
- Mes vacío con día seleccionado: no puede ocurrir (se deselecciona al cambiar de mes).
- Conciertos con `dateConfirmed === false` (festival con día por confirmar) no cuentan como mes con conciertos, igual que en la rejilla. Si un mes solo tiene de esos, se considera vacío.
- El calendario de la ficha de grupo y el de la portada comparten `mountCalendar`, así que el cambio aplica a ambos. Hay que verificar que `linkBands` no se ve afectado.
