# BOLO-176: SSR 5, islas de favoritos y calendario

## Objetivo
Que el botón de favorito funcione sobre las filas pintadas por el Worker, antes (o aunque falle) la carga de datos, sin regresiones.

## Alcance y decisiones
- Isla nueva solo para el ♡: el Worker deja un hueco vacío y el cliente lo rellena con `renderFavoriteButton` (misma lógica, textos y analítica). Sin JS no se ve ningún botón.
- La SPA sigue sustituyendo `#listing` al llegar los datos. Quitar esa sustitución exige llevar filtros, venta y reloj a islas (paso 4 del ADR 0003): fuera.
- Lista de `/favorites`: depende de localStorage, sigue pintada en cliente sobre el armazón actual. Sin cambios.
- Calendario: se interpreta como el selector de fechas (BOLO-111). Ya lo monta el cliente y sin JS existe el formulario `from`/`to` (BOLO-175). Sin cambios de código, solo verificar que no hay regresión. Las acciones .ics/Google del menú ⋯ no se adelantan al HTML del servidor.
- Sin CSS nuevo, sin dependencias, sin textos nuevos, sin tocar presupuestos.

## Pasos
1. `worker/ssr.js`: en `row()`, tras `.details`, añadir `<div class="row-fixed" data-island="fav" data-slug data-name data-source="concert"></div>` solo si hay grupo. En la ficha de grupo las filas pueden no traer `c.band` (`linkBands` false): `list`/`bandListing` deben usar el `band` de la página. Comprobar en `render.js` (línea ~190) cuándo pinta la SPA el corazón y seguir esa regla.
2. `worker/ssr.js`: mismo hueco (`data-source="band"`) en `.band-card-head` de `bandListing`, como hace `renderBandCard`.
3. Nuevo `web/src/islands.js`: `hydrateIslands(root)` añade el botón a cada `[data-island="fav"]` vacío (idempotente). Import estático: `favorite-button.js` ya está en el bundle inicial.
4. `web/src/main.js`: `hydrateIslands(listing)` antes del primer `show()`.
5. `web/src/app.js` (`loadAndRender`): si venía de SSR y el foco está en un `button.fav` dentro del contenedor, devolverlo tras repintar al primer botón con el mismo `data-slug`.
6. Nota de una línea en `docs/adr/0003-ssr-worker-islas.md` y en `CLAUDE.md` (isla del ♡ hecha; sustitución de la SPA pendiente).

## Tests
- `tests-js/ssr.test.js`:
  - el HTML lleva el hueco con slug y nombre escapados en portada, grupo y estilo (ES y EN), y ningún `<button class="fav">` del servidor;
  - `hydrateIslands` pinta el botón, el clic guarda el favorito y llamarla dos veces no duplica;
  - con fetch fallido, el corazón sigue funcionando;
  - el foco se conserva al sustituir la SPA;
  - el test de paridad actual sigue pasando.
- `e2e/ssr-islands.spec.js` (nuevo): con `/api/concerts*` abortado, pulsar ♡ en una fila de `/`, ver `aria-pressed="true"` y que persiste al recargar; repetir en `/en/bands/:slug`.
- `npm run check`, `npm run size` y `npm run test:e2e` (incluye `ssr-no-js`, favoritos, `date-filter` y axe). Algunos specs figuran como nunca ejecutados: si fallan, comprobar contra `main` antes de atribuirlo al cambio.

## Datos de internet
No hacen falta; no interviene el investigador.

## Riesgos y dudas
- "Calendario" es ambiguo en el ticket; la interpretación de arriba conviene dejarla comentada en Jira.
- Alcance mínimo: no se hidrata el HTML para quedarse; la SPA lo reemplaza. Si el ticket exige que no lo reemplace, es bastante más que talla M.
- El corazón aparece al ejecutar el JS y puede reajustar líneas de la fila (CLS). Vigilar en Lighthouse; no se reserva hueco para no dejar espacio vacío sin JS ni gastar CSS.
- En escritorio la fila SSR tiene 3 hijos en una rejilla de 4 columnas: revisar que el corazón no quede descolocado.
- La caché de HTML se invalida por id de despliegue: el marcado nuevo entra al desplegar.
