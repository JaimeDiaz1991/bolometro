# Plan BOLO-2: Calendario de conciertos

## Objetivo
Añadir una vista de calendario mensual (rejilla navegable, días con concierto señalados y seleccionables con su detalle) encima de la lista actual, que se mantiene como vista inferior.

## Pasos
1. `web/src/calendar.js` (puro, sin DOM, sin dependencias): 
   - `initialMonth(concerts, today)` devuelve `{year, month}` del primer concierto con fecha >= hoy (fecha ISO); si no hay próximos, el del último concierto; si no hay conciertos, el mes actual. Una entrada con `date` inválida se ignora.
   - `addMonths({year, month}, n)` (cruza de año).
   - `buildMonthGrid({year, month}, concerts)` devuelve semanas (lunes primero) de celdas `{date, day, inMonth, concerts[]}`; usar solo UTC/ISO, nunca `new Date()` local.
   - `monthLabel(ym, locale)` y `weekdayLabels(locale)` con Intl (UTC).
2. `web/src/calendar-render.js` (DOM con `createElement`/`textContent`, nada de `innerHTML`):
   - Cabecera con botones "mes anterior" / "mes siguiente" (`aria-label` traducido) y título del mes en `aria-live="polite"`.
   - Rejilla `role="grid"`, cabeceras `columnheader`, celdas `gridcell`. Los días con concierto son `<button>` con `aria-label` ("15 de enero, 1 concierto"), `aria-pressed` si están seleccionados y clase `has-concert`. Los días sin concierto no son interactivos. El día de hoy se marca con `aria-current="date"`.
   - Panel de detalle (`aria-live="polite"`) con ciudad, sala, hora y enlace de entradas (https, `rel="noopener noreferrer"`) del día seleccionado. Sin selección muestra una indicación traducida.
   - Teclado: Tab/Enter/Espacio sobre los botones (sin trampas de foco). Flechas opcionales, solo si es barato.
3. Estado: `app.js` guarda `{month, selectedDate}` en cada contenedor. Cambiar de mes o de idioma repinta sin llamar a la API (reutiliza el mecanismo `refresh`). El mes inicial sale de `initialMonth`. Si el día seleccionado ya no está en el mes mostrado, se deselecciona. Tras elegir un día, el foco se queda en su botón.
4. `view.js`: añadir `time` y `ticketUrl` crudos al view model (la hora ya está en `when`) para que el detalle no tenga que analizar texto. Sin romper `view.test.js`.
5. `render.js`/`index.html`: `renderList` pasa a pintar calendario + lista + pie de fuentes en el mismo contenedor `#listing`. No hay `<script>` inline. La lista conserva ids y clases actuales. Con 0 conciertos se muestra solo el mensaje vacío.
6. `locales/es.json` y `en.json`: claves nuevas con las mismas claves en ambos idiomas (`calendar`, `prevMonth`, `nextMonth`, `selectDay`, `dayWithConcerts_one/other`, `time`, `noConcertsThisMonth`, `listHeading`, etc.).
7. `styles.css`: rejilla de 7 columnas, resaltado del día con concierto (no solo color: también marca o borde), foco visible, selección y hoy distinguibles, adaptable a móvil (celdas táctiles >= 40px) y compatible con `prefers-reduced-motion`.

## Tests (vitest, `tests-js/`)
- `calendar.test.js` (puro):
  - Mes inicial: próximo concierto, solo pasados, vacío y cambio de año.
  - `addMonths` en diciembre y enero.
  - Rejilla: semanas empiezan en lunes; febrero bisiesto y no bisiesto; días fuera del mes; conciertos asignados al día correcto; dos conciertos el mismo día.
- `calendar-render.test.js` (happy-dom):
  - Los días con concierto son botones y los demás no.
  - Clic y Enter en un día muestran ciudad, sala, hora y enlace de entradas. `aria-pressed` pasa a true.
  - Anterior/siguiente cambian de mes y el título, y el límite de año funciona.
  - Un `<img onerror>` en `city` o `venue` se queda como texto (sin `innerHTML`). Entradas con `http://` no generan enlace.
  - Cambiar a `en` repinta con textos en inglés.
- Actualizar `render.test.js`, `view.test.js`, `i18n.test.js` (paridad de claves es/en) y `english-code.test.js` (nuevos archivos y nombres en inglés).
- Comprobar: `npm test`, `python3 -m pytest -q` y `npm run build` sin errores.

## Datos
No hacen falta datos nuevos: se usa `data/concerts-itaca-band.json` vía `/api/concerts`. No interviene el investigador. El worker no cambia.

## Riesgos y dudas
- Hoy (2026-12-03) puede que no haya conciertos próximos. Se cubre con el fallback del mes inicial y con un test.
- Para el mes inicial, el "hoy" del cliente puede diferir del de Europe/Madrid usado en el servidor. Como el API ya filtra los pasados, basta tomar el primer concierto de la lista y no hace falta calcular "hoy".
- Patrón ARIA `grid` completo (flechas) añade complejidad. Se propone una tabla con botones, con Tab y Enter, como mínimo aceptable. Decisión del programador.
- Varios conciertos el mismo día: el detalle los lista todos.
- Los textos de fechas dependen de la versión de ICU. Los tests no deben fijar cadenas exactas de Intl.
