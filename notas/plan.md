# Plan BOLO-9: filtrar conciertos por ciudad y mes

## Objetivo
Permitir filtrar la lista (y el calendario) por ciudad y mes, con contador, botón «Quitar filtros», estado vacío específico y filtro persistido en la URL (`?ciudad=Burgos&mes=2027-03`).

## Decisiones
- Dos `<select>` nativos (accesibles por teclado sin trabajo extra), con `<label for>` visible. Opción vacía «Todas las ciudades» / «Todos los meses».
- Las opciones se derivan de los datos (ciudades únicas ordenadas; meses `YYYY-MM` únicos ordenados). Nada de datos nuevos.
- Filtrado en el cliente (el Worker ya devuelve la lista completa de próximos). No se toca `worker/`.
- Parámetros URL: `ciudad` (nombre exacto) y `mes` (`YYYY-MM`). Valores que no existen en los datos se ignoran (sin romper) y se limpian.
- Sin `innerHTML` con datos ni scripts inline. Textos en `web/src/locales/{es,en}.json` (el ticket habla de mensajes.js; aquí es i18next). Código en inglés (hay test `english-code`).

## Pasos
1. Nuevo `web/src/filters.js` (puro, sin DOM):
   - `readFilters(search)` -> `{ city, month }` desde un query string.
   - `writeFilters(filters)` -> query string (vacío si no hay filtros).
   - `filterConcerts(concerts, { city, month })` (month = prefijo de `date`).
   - `filterOptions(concerts)` -> `{ cities, months }`.
   - `sanitizeFilters(filters, options)` descarta valores inexistentes.
2. `web/src/view.js`: añadir `month` (`YYYY-MM`) y `monthLabel` localizado (vía `format.js`, p. ej. «marzo de 2027») a cada concierto, o calcularlo en filters; mantener `isNext` calculado sobre el total (el «Próximo» no cambia al filtrar; si el próximo queda fuera del filtro, simplemente no se muestra).
3. `web/src/render.js`: función `renderFilters(view, state, onChange)` dentro de `renderList`: `<form role="search" aria-label>` con los dos selects, botón `type="button"` «Quitar filtros» (deshabilitado u oculto sin filtros activos). Contador `aria-live="polite"` con `concertCount` sobre la lista filtrada. La lista y el calendario reciben solo los conciertos filtrados.
4. Estado vacío específico: claves i18n `noConcertsCity` («Ningún concierto en {{city}}»), `noConcertsMonth` («Ningún concierto en {{month}}»), `noConcertsCityMonth` («Ningún concierto en {{city}} en {{month}}»); el genérico `noConcerts` solo si no hay datos. En vacío por filtro se mantiene visible el formulario y el botón «Quitar filtros».
5. `web/src/app.js`: el `state` (que ya sobrevive al cambio de idioma) guarda `filters` inicializados con `readFilters(location.search)`; al cambiar un select: actualizar state, `history.replaceState` (o `pushState`) con `writeFilters`, repintar y devolver el foco al control cambiado (el repintado reemplaza el DOM). «Quitar filtros» limpia state y URL y enfoca el primer select. Escuchar `popstate` para releer la URL.
6. i18n: añadir a `es.json` y `en.json` (mismas claves; el test i18n las compara): `filterCity`, `filterMonth`, `allCities`, `allMonths`, `clearFilters`, `filtersLabel`, `noConcertsCity`, `noConcertsMonth`, `noConcertsCityMonth`.
7. `web/src/styles.css`: estilos de la barra de filtros (flex wrap, foco visible, objetivos táctiles >= 44px, responsive).
8. Calendario: recibe los conciertos filtrados; revisar que el mes inicial salga de los datos filtrados y que el estado `month` del calendario no apunte a un mes sin sentido tras filtrar (resetear `state.month` al cambiar filtros).

## Tests (vitest, `tests-js/`)
- `filters.test.js` (nuevo): lectura/escritura de URL (incluye valores raros, `%20`, duplicados, sin parámetros), `filterConcerts` por ciudad, mes y ambos, `filterOptions`, `sanitizeFilters`.
- `render.test.js` / nuevo `filters-render.test.js` (happy-dom): hay dos selects con label asociado; cambiar el select filtra la lista y actualiza el contador («1 concierto»); «Quitar filtros» restaura y limpia la URL; estado vacío «Ningún concierto en Burgos» con el botón disponible; `?ciudad=Burgos` inicial preselecciona; valor inválido en URL se ignora; ningún dato inyectado se interpreta como HTML (ciudad con `<b>`); foco conservado tras cambiar; cambio de idioma conserva filtros.
- Ampliar `i18n.test.js` si hace falta (paridad es/en) y que `english-code.test.js` siga pasando.
- Regresión: `npm test` completo, `python3 -m pytest -q` y `npm run build`.

## Datos de internet
No se necesitan. Los filtros usan `data/concerts-itaca-band.json` tal cual. Para probar con más de una ciudad/mes, los tests usan fixtures propios.

## Riesgos y dudas
- Con pocos conciertos reales (una banda) los filtros aportan poco; es pensado para crecer. Opcional: ocultar el bloque si solo hay una ciudad y un mes (decisión propuesta: mostrarlo siempre si hay >= 2 conciertos, ocultarlo con 0-1).
- `replaceState` vs `pushState`: se propone `replaceState` para no ensuciar el historial; `popstate` queda cubierto igualmente.
- Repintado completo pierde el foco: hay que restaurarlo explícitamente (accesibilidad).
- Nombres de ciudad con tildes/mayúsculas en la URL: comparar de forma exacta tras `decodeURIComponent`; considerar comparación insensible a mayúsculas para enlaces escritos a mano.
- «Próximo» y cuenta atrás se calculan sobre el total para no engañar al filtrar.
