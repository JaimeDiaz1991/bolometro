# Plan BOLO-175: SSR 4, filtros como formulario GET sin JS

## Objetivo
Con JavaScript desactivado, filtrar los conciertos de `/` y `/en` con un formulario GET que filtra el Worker, sin cambiar el comportamiento con JS.

## Alcance
- Dentro: `estilo`, `ciudad`, `from`, `to`, `q`, `festivals=0` (los nombres de URL que ya usa la SPA).
- Fuera: `fav` y `near` (dependen del navegador), `view=map`, formulario en `/styles` y `/bands`, filtrar el directorio de grupos y estilos de `#extras`.

## Pasos
1. `worker/ssr.js`: `filterForm({ filters, cities, metro, styles, hasFestivals, lang })` con `html``.
   - `<noscript><form method="get" action="/ o /en">`. Dentro de `<noscript>`, los usuarios con JS no lo ven: sin CLS, sin choque con la SPA y sin CSS nuevo.
   - No usar la clase `.filters` (activa la barra sticky y `:root:has(form.filters)`). Sin `style` ni nada inline.
   - Cada control con `<label>`: select `estilo`, select `ciudad`, `type="date"` `from` y `to`, `type="search"` `q` (maxlength como en `search.js`), checkbox `festivals` con `value="0"` y texto `filterNoFestivals` (solo si `hasFestivals`), botón enviar y enlace "Quitar filtros". Valores actuales preseleccionados.
   - Reutilizar claves de `es.json`/`en.json`; añadir solo las que falten (p. ej. "Filtrar").
   - `homeListing` recibe el formulario delante de la lista. Con 0 resultados y filtros, texto de vacío por filtros y el formulario sigue visible.
   - Verificar: test en `tests-js/ssr.test.js` (escape, valores preseleccionados, ES/EN).
2. `worker/index.js`, `homePage` y la ruta `/`: leer con `readFilters`, sanear con `filterOptions` + `sanitizeFilters` y filtrar con `repository.listConcerts({ from: today, style })` + `filterConcerts`.
   - Pasar a `filterConcerts` solo `city`, `from`, `to`, `q`, `hideFestivals`.
   - La API da `c.band = {slug, name}` y `date_end`; `filterConcerts` espera `artist`, `bandSlug` y `dateEnd`. Mapear antes de filtrar (mirar `web/src/view.js`), o `q` y los festivales de varios días fallan.
   - Ciudades y estilos de los selects salen de la lista sin filtrar.
   - GET envía campos vacíos (`?estilo=&ciudad=`): deben equivaler a sin filtro. Si llega solo `from` o solo `to`, completar el otro (`9999-12-31` / hoy); un rango inválido se ignora.
   - Verificar: tests en el fichero de tests del SSR del Worker, uno por filtro y combinado.
3. Caché (`cachedPage`): añadir a la clave `writeFilters` de los filtros ya saneados (`q` incluida solo como motivo para no cachear).
   - Con `q`, no usar la caché (texto libre, claves sin límite).
   - El HTML debe depender solo de los filtros saneados (parámetros desconocidos no cambian nada). El ETag sigue saliendo del cuerpo.
   - Verificar: dos ciudades dan HTML distinto, `?utm=x` comparte clave con `/`, `?q=` no hace `put`.
4. `e2e/ssr-no-js.spec.js`: test nuevo (abajo).
5. Comprobar la SPA con las URL que genera el formulario (campos vacíos): sin aviso de "filtros no válidos". `cleanInvalidParams` en `render.js` parece tolerarlo.
6. `npm run check`, `npm run test:e2e` y una línea en `CLAUDE.md`.

## Tests que lo demuestran
- e2e sin JS, ES y EN: ir a `/`, elegir ciudad en el select, enviar; la URL lleva `?ciudad=` y todas las filas son de esa ciudad. Repetir con estilo y con `q` sin resultados (texto vacío y formulario presente).
- Vitest: filtros en servidor, escape de `?q="><script>`, clave de caché.
- Siguen en verde `ssr-no-js`, `security`, `a11y`, `filter-bar` y `npm run size` (sin subir umbrales).

## Datos de internet
No hacen falta.

## Riesgos y dudas
- `index.html` tiene un `<noscript>` "Esta página necesita JavaScript": confirmar que la portada ya lo quita (`meta.noscript = ""` en `homePage`).
- El formulario nativo sin estilos propios se verá sencillo. Si hace falta CSS, mínimo y dentro del presupuesto.
- Sin JS, `/bands` y `/styles` siguen sin formulario. Si el ticket los exige, sería una ampliación con el mismo helper.
