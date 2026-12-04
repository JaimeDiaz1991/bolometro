# Plan BOLO-73: Buscador de grupos, salas y ciudades

## Objetivo
Campo de búsqueda con autocompletado (combobox ARIA) sobre grupos, salas y ciudades, tolerante a tildes y mayúsculas, con `?q=` compartible y enlace a «Sugiere un grupo» cuando no hay resultados. Solo front (`web/src`), sin cambios en Worker ni `data/`.

## Hallazgos
- Los filtros viven en `web/src/filters.js` (`readFilters`/`writeFilters`, params `ciudad`, `mes`, `estilo`, `fav`) y se pintan en `render.js` (`renderFilters`, form `role="search"`). `app.js` guarda los filtros en la URL con `replaceState` y relee en `popstate`.
- «Sugiere un grupo» NO existe en el código. Destino más simple: `ISSUES_URL` de `web/src/shared/accessibility.js` (`https://github.com/JaimeDiaz1991/bolometro/issues/new`), con `?title=` prerrellenado ("Sugerencia de grupo: <q>"). Sin correos ni datos personales. Enlace con `target="_blank" rel="noopener"`.
- Datos disponibles en cliente: conciertos (`band`, `bandSlug`, `venue`, `city`, `area`) y el directorio de grupos (`linkBands`). No hace falta API nueva.

## Pasos
1. Módulo puro `web/src/search.js`:
   - `normalize(s)`: NFD, quita diacríticos, minúsculas, colapsa espacios.
   - `buildIndex(concerts, bands)`: entradas únicas `{type: "band"|"venue"|"city", label, slug?, key}`. Grupos de `bands` (incluye los sin concierto) y de conciertos; salas y ciudades (`areaOf`) deduplicadas.
   - `search(index, query, limit=8)`: coincidencia por prefijo de palabra antes que por subcadena; orden: tipo (grupo, sala, ciudad), luego posición, luego alfabético (`localeCompare("es")`). Consulta vacía o de menos de 2 caracteres devuelve `[]`.
   - `matchesQuery(concert, q)`: true si `q` normalizado está en grupo, sala, ciudad o área.
   - `readQuery(search)`: valida `q` (trim, máx. 80 caracteres). `writeQuery` se integra en `writeFilters`.
2. `filters.js`: añadir `q` a `NO_FILTERS`, `readFilters` (solo presente si no está vacío, para no cambiar la forma actual), `writeFilters`, `hasFilters`, `filterConcerts` (usa `matchesQuery`) y `sanitizeFilters` (conserva `q`). «Quitar filtros» también limpia `q`.
3. Componente `web/src/search-box.js` (DOM sin `innerHTML`; todo con `el()`/`textContent`):
   - `<input type="search" role="combobox" aria-autocomplete="list" aria-expanded aria-controls aria-activedescendant autocomplete="off">` con `<label>` visible, y `ul role="listbox"` con `li role="option"` e ids únicos. Cada opción lleva un texto de tipo («Grupo», «Sala», «Ciudad»).
   - Teclado: flecha abajo/arriba, Enter selecciona, Escape cierra (y, si ya está cerrado, limpia), Home/End. Región `aria-live="polite"` con «N resultados» / «Sin resultados».
   - Selección: grupo -> navega a `/bands/:slug` con `localHref` (i18n); ciudad -> aplica filtro `ciudad`; sala -> fija `q` con el nombre de la sala. Enter sin opción activa aplica `q` libre.
   - Sin resultados: mensaje con enlace «Sugiere un grupo» (`ISSUES_URL` + title). Se muestra también en el listado vacío cuando `q` no encuentra conciertos (`emptyText` en `render.js`).
   - Debounce no necesario (índice en memoria); cerrar al perder el foco con `focusout` comprobando `relatedTarget`.
4. Integrar en `render.js` (`renderFilters`, primer campo del form `role="search"`) y repintar con `update({...filters, q}, "search-q")`, devolviendo el foco al input. `app.js` ya persiste y relee la URL, así que `?q=` funciona en `popstate` y al compartir.
5. i18n `es.json` y `en.json`: `searchLabel`, `searchPlaceholder`, `searchType{Band,Venue,City}`, `searchResults` (plural), `searchNoResults`, `suggestBand`, `suggestBandHint`. Misma estructura en ambos idiomas (hay un test de paridad de claves).
6. CSS en la hoja actual: combobox, listbox con foco visible, contraste claro/oscuro y `min-height` 44 px en móvil (375 px) para no romper la tarjeta compacta.
7. SEO: `?q=` no cambia canonical (el Worker ya ignora la query); comprobar que no se inyecta `q` en metas. No tocar `docs/openapi.yaml` (no hay API nueva).
8. Docs: línea en `CLAUDE.md` (Buscador BOLO-73) y nota breve de «Sugiere un grupo» -> issues en `docs/plantilla-alta-grupo.md`.

## Tests (vitest, happy-dom, en `tests-js/`)
- `search.test.js` (puro): tildes («bolometro» -> «Bolómetro»), mayúsculas, ñ, prefijo antes que subcadena, deduplicación de salas y ciudades, límite, consulta corta, `matchesQuery`, orden estable.
- `filters.test.js` (ampliar): lectura y escritura de `q`, `hasFilters`, `filterConcerts` combinado con ciudad y mes, `q` demasiado largo.
- `search-box.test.js`: roles y atributos ARIA, navegación con teclado y `aria-activedescendant`, selección de cada tipo, Escape, estado sin resultados con enlace correcto (`rel`, `href` de issues), sin `innerHTML` (un grupo con `<img onerror>` se pinta como texto).
- Ampliar `tests-js/` a11y con axe-core en happy-dom para el combobox abierto y vacío. Ejecutar `npm test` y `python3 -m pytest -q` sin regresiones. Opcional (no entra en `npm test`): un caso en `e2e/` de `?q=bolometro`.

## Datos
No hacen falta datos reales ni investigador.

## Riesgos y dudas
- «Sugiere un grupo» no existe: se usa el formulario de issues de GitHub. Si producto prefiere otro canal, solo cambia la constante.
- Si el catálogo crece, el índice en cliente puede quedar corto: ahora hay pocos grupos y el directorio ya viene completo. Reevaluar con un endpoint si supera cientos.
- Que una sala fije `q` (y no un filtro propio) es simple y compartible, pero no es un select. Se acepta.
- El `?q=` con búsqueda en `/bands/:slug` se ignora (solo aplica en la agenda); confirmar que no confunde.
- Conflicto de foco/teclado con el menú «⋯» y los toasts: probar que Escape no cierra otros elementos.
