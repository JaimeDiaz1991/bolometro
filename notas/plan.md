# Plan BOLO-52: el detalle de un día del calendario no muestra el grupo ni filtra el listado

## Objetivo
Que cada línea del detalle de un día del calendario muestre el grupo (enlace a `/bands/:slug`), que seleccionar un día filtre el listado de debajo a ese día, y que el día se pueda deseleccionar.

## Diagnóstico (código actual)
- `web/src/calendar-render.js`: `detailItem(concert)` solo pinta ciudad, sala, hora, estado y entradas. No usa `concert.artist` ni `concert.bandSlug`.
- `select(date)` siempre asigna la fecha. Pulsar otra vez el día seleccionado no lo deselecciona. Solo se deselecciona al cambiar de mes o al cambiar un filtro.
- `web/src/render.js` (`renderList`): llama a `renderCalendar(filtered, state, {})`. El calendario repinta solo su propio nodo, así que el listado (`#concerts`, contador) nunca se entera de `state.selectedDate`.
- `concertItem` ya enlaza al grupo con `linkBands && c.bandSlug && c.artist` (`<a href="/bands/slug" data-link>`). En `/bands/:slug` `linkBands` es falso porque el grupo es siempre el mismo.

## Decisión (modo autónomo) y justificación
Seleccionar un día FILTRA el listado (no hace scroll). Motivos:
- El listado ya está filtrado por ciudad, mes y favoritos. Un filtro por día encaja con ese modelo y con el contador `aria-live` («N conciertos»), que anuncia el cambio.
- El scroll no da ningún estado que se pueda quitar, y mueve el foco y la vista sin que el usuario lo pida. Con un filtro, el resultado es visible sin desplazarse.
- Con 2 conciertos y un listado de 28, filtrar es lo que el usuario espera al ver «el listado sigue mostrando los 28».
- Desmarcar: pulsar de nuevo el mismo día (toggle con `aria-pressed`) y un botón visible «Quitar filtro de día» junto al detalle y en el listado. El botón «Limpiar filtros» también lo quita. No se hace scroll automático.
- El día NO se guarda en la URL. Es un estado de vista, como ahora. Se descarta cambiar la URL para no tocar router/Worker/SEO.

## Pasos
1. **Grupo en el detalle** (`calendar-render.js`). En `detailItem`, si `concert.artist` y `concert.bandSlug` existen, añadir antes de la ciudad un `<a class="detail-band" href="/bands/${encodeURIComponent(slug)}" data-link>` con el nombre como `textContent`. Aceptar la opción `linkBands` en `mountCalendar`/`renderCalendar` (por defecto false, igual que en el listado). Con `linkBands` falso (página de grupo) no se pinta, porque es redundante. Si hay artista pero no slug, pintar solo texto. Si `render.js` no pasa `linkBands`, hoy no habría nombre: hay que pasarlo (paso 3).
2. **Toggle de selección** (`calendar-render.js`). `select(date)`: si `state.selectedDate === date` se pone a `null`, si no, se asigna. Tras repintar, el foco vuelve al botón de ese día (existe siempre, es un día con conciertos del mes). Nueva opción `onSelect(date|null)` que se llama tras cada cambio de selección.
3. **Filtrar el listado** (`render.js`).
   - `renderList` pasa a `renderCalendar` `{ linkBands, onSelect }`. El calendario se alimenta de `filtered` (sin filtro de día), para que siempre se vean los demás días y se pueda cambiar de día.
   - Calcular `listed = state.selectedDate ? filtered.filter(c => c.date === state.selectedDate) : filtered`. El contador, el encabezado y el `<ul>` usan `listed`.
   - Para no repintar y perder el foco del calendario: `onSelect` repinta solo la zona del listado (contador + `ul`) o llama a `renderList` y luego devuelve el foco al botón del día (`button[data-date]`). Elegir la opción más simple que mantenga el estado de mes (`state.month` ya sobrevive, solo se borra en `update`).
   - Si al cambiar de mes se descarta la selección (ya ocurre en `mountCalendar`), el listado debe volver a mostrar todo: `mountCalendar` llama a `onSelect(null)` en ese caso.
   - Con un día seleccionado, mostrar encima del listado una línea «Mostrando solo el {{date}}» con un botón «Quitar filtro de día» (`type=button`, clase `clear-day`). Debe tener foco visible. Al quitarlo, el foco va al botón del día.
   - `update()` (cambio de filtros) ya pone `state.selectedDate = null`; se mantiene.
4. **i18n** (`web/src/locales/es.json` y `en.json`, mismas claves en ambos):
   - `showingDay`: «Mostrando solo el {{date}}» / «Showing only {{date}}»
   - `clearDayFilter`: «Quitar filtro de día» / «Clear day filter»
   - `selectDay` (existente): ajustar a «Elige un día marcado para ver el detalle y filtrar el listado.» y su equivalente en inglés.
   - `dayWithConcerts` (aria-label del botón de día): añadir indicación de que pulsar de nuevo lo deselecciona solo si hace falta. `aria-pressed` ya comunica el estado, así que se deja el label tal cual para no duplicar.
   - `concertCount` ya cubre el contador. Comprobar que existe el test que compara claves es/en.
5. **Estilos** (`web/src/styles.css`): `.detail-band` (peso y enlace legible), `.clear-day` con el estilo de botón secundario existente. Sin colores nuevos con contraste dudoso; mantener `:focus-visible`.
6. **Accesibilidad**: `aria-pressed` ya está en el botón de día y debe reflejar el toggle. Contador `aria-live="polite"` anuncia el nuevo número. El detalle sigue en `aria-live`. Sin `innerHTML` ni scripts inline (regla del proyecto). El enlace del grupo usa `data-link` para el router.
7. **Docs**: una línea en `CLAUDE.md` solo si el orquestador lo considera oportuno (el despachador no cambia `VERSION`).

## Tests (vitest, `tests-js/`)
En `tests-js/calendar-render.test.js` (ampliar las fixtures con `artist` y `bandSlug`):
- El detalle incluye el nombre del grupo como enlace `a[href="/bands/<slug>"][data-link]` con `linkBands: true`; sin `linkBands` no hay enlace de grupo.
- Dos conciertos el mismo día (caso 5 feb 2027: Itaca Band en Burgos, Ginebras en Santiago): ambas líneas llevan su grupo.
- Nombre malicioso (`<img onerror>`) queda como texto.
- Pulsar el mismo día dos veces deselecciona: `aria-pressed` pasa a `false`, `state.selectedDate` a `null`, el detalle vuelve al texto `selectDay`, el foco queda en el botón.
- `onSelect` se llama con la fecha, con `null` al deseleccionar y con `null` al cambiar de mes.

En `tests-js/render.test.js` (o fichero nuevo `tests-js/day-filter.test.js`):
- Con 3 conciertos en 2 días, pulsar un día deja en `#concerts` solo los de ese día y el contador dice el número correcto.
- Aparece «Mostrando solo el…» y el botón «Quitar filtro de día»; al pulsarlo (o al pulsar de nuevo el día) vuelve el listado completo.
- Cambiar un filtro (ciudad) o de mes limpia el día y el listado.
- Los demás días siguen siendo botones tras filtrar (se puede cambiar de día).
- Versión en inglés: textos nuevos traducidos.
- El test de paridad de claves es/en pasa (revisar test existente en `tests-js/`).
- Un test axe (patrón de `tests-js/helpers/favorites-e2e.js`) con un día seleccionado: sin violaciones.
- Revisar `tests-js/favorites-*.test.js`, `filters-render.test.js` y `band-card.test.js`, por si dependen del número de elementos del listado.

Verificación final: `npm test` y `python3 -m pytest -q`.

## Datos reales
No hacen falta. No interviene el `investigador`.

## Riesgos y dudas abiertas
- `renderList` repinta todo el contenedor: si se repinta entero al seleccionar, hay que devolver el foco al botón del día, y el `aria-live` del contador puede anunciar dos veces. Preferible repintar solo la parte del listado.
- La selección no se guarda en la URL ni se conserva al recargar o cambiar de idioma; es coherente con el comportamiento actual (`state` del llamador).
- `favorites-view.js` también usa `renderList`/calendario: comprobar que el grupo se muestra allí (usa `linkBands`) y que el filtro de día no rompe el estado vacío.
- Los concertos sin `bandSlug` (datos viejos o la página de grupo) no deben producir enlaces rotos.
- Si el orquestador prefiere scroll en vez de filtro, el cambio estaría limitado al paso 3. Mantengo el filtro por las razones de arriba.
