# Plan BOLO-30: UI de la página de grupo `/bands/:slug`

## Objetivo
Completar la página `/bands/:slug` con una ficha del grupo (nombre, estilos enlazados, fecha de actualización) encima del calendario y la lista existentes, filtrados por grupo y reutilizando `renderList`, y asegurar un 404 amigable para slugs inexistentes.

## Estado actual (explorado)
- Ya hecho por BOLO-28: `router.js` (`parseRoute` -> `{name:"band",slug}`), `app.js#renderRoute` rama `band` (`api.fetchBand(slug)` -> `renderList` con calendario, lista y fuentes; `related` en `extras`; título/h1 por `head.js` con `bandTitle/bandHeading/bandDescription`), 404 con `paintNotFound` (`notFoundText` + enlace a `/`) y `headNames` para el cambio de idioma.
- API `GET /api/bands/:slug` (worker/index.js `bandDetail`) devuelve `{slug, name, styles:{primary,secondary}, updated_on, sources, concerts, related}`; 404 JSON si no existe. `api.fetchBand` mapea 404 a `kind:"notfound"`.
- Falta: la ficha. `app.js` descarta `data.styles` (solo guarda `related`), y no hay estados vacíos propios de grupo (grupo sin conciertos próximos).
- Calendario: se reutiliza tal cual `renderList` -> `renderCalendar`; NO crear otro calendario.

## Pasos
1. `web/src/render.js`: nueva función exportada `renderBandCard(band, styles)` (sin `innerHTML`; usar el helper `el`). Devuelve `<section class="band-card" aria-labelledby="band-card-heading">` con `<h2 id="band-card-heading">` (nombre del grupo, `b.name`), y si hay estilos una lista de enlaces `a[data-link]` a `/styles/<slug>` (primario primero, luego secundarios; nombre en el idioma activo vía `styles` de `/api/styles`, o el slug si no hay lista). Reutilizar la resolución de nombre de `renderDirectory` (extraer un helper `styleNameIn(styles, slug, lang)` compartido).
2. `web/src/app.js`, rama `band` de `fetcher`: guardar `extrasData = { related, band: {slug,name,styles}, styles }`; pedir `api.fetchStyles()` con `.catch(() => null)` (secundario: si falla, la ficha sale con slugs). `paintExtras` pinta la ficha. Decisión de colocación: la ficha va ANTES del listado; como `#extras` está después de `#listing`, añadir en `web/index.html` un contenedor `#band-card` antes de `#listing` (o pasar `{card}` en `renderRoute`) y vaciarlo en cada `renderRoute`. Mantener el patrón `extrasRedraws` para repintar al cambiar de idioma (`refreshRoute`) y vaciarlo en rutas que no son grupo. Actualizar `main.js` para pasar el contenedor.
3. Grupo sin conciertos próximos: `renderList` ya muestra `empty`; añadir clave `noConcertsBand` ("Este grupo no tiene conciertos próximos.") en `es.json`/`en.json` y usarla en `emptyText` cuando la ruta es de grupo (parámetro opcional `emptyKey` en `renderList`/`loadOptions`). La ficha y el enlace a relacionados se mantienen.
4. Enlaces de la ficha: el nombre en cada concierto NO se enlaza (`linkBands: false` ya aplicado para la ruta band, evita autoenlace). Comprobar que `Volver al inicio` (`backHome`) existe en la ficha como enlace `a[data-link][href="/"]`.
5. 404: el slug inexistente ya pasa por `kind:"notfound"` -> `showNotFound` sin parpadeo. Mejorar `paintNotFound` solo si hace falta: añadir `role`/foco en h1 (ya lo hace `finish`) y, para rutas `band`, un texto específico `bandNotFoundText` ("No encontramos ese grupo.") con enlace a `/` (el directorio de la home). Mantener `notFoundTitle` y `canonical` coherentes (`applyRouteHead(..., {name:"notfound"})`). El Worker ya sirve `index.html` para `/bands/<slug>` (status 200 SPA; no cambiar, está cubierto por `worker.test.js`).
6. i18n: claves nuevas en `es.json` y `en.json` con la misma estructura (hay test de paridad en `i18n.test.js`): `bandCardStyles` ("Estilos"/"Styles"), `noConcertsBand`, `bandNotFoundText`. Reutilizar `bandsHeading`/`stylesHeading` si encajan.
7. `web/src/styles.css`: estilos mínimos de `.band-card` (misma paleta/tokens que `.directory`; respetar `theme-contrast.test.js`, no introducir colores nuevos sin verificar contraste).
8. `head.js`: sin cambios previstos (título y h1 por ruta ya funcionan); verificar que `og:url`/canonical usan `/bands/<slug>` codificado.
9. Ejecutar `npm test` y `python3 -m pytest -q`; `npm run build`. No tocar `VERSION`.

## Tests (vitest, happy-dom)
En `tests-js/app-routes.test.js` (ampliar `fakeApi`: `fetchBand` devuelve `styles:{primary:"punk",secondary:["rock"]}`) y en `tests-js/render.test.js`:
- `renderBandCard`: muestra el nombre en `h2`; enlaces `a[data-link]` a `/styles/punk` y `/styles/rock` en ese orden con nombres en ES y en EN (tras `setLanguage("en")`); sin estilos no pinta la lista; nombres con `<script>` se insertan como texto (sin `innerHTML`).
- Ruta `band`: la ficha aparece antes del listado; el listado contiene solo conciertos del grupo y el calendario (`.calendar` / selector usado en `calendar-render.test.js`) está presente, es decir, se reutiliza `renderList`.
- `refreshRoute` tras cambiar a EN repinta la ficha (nombres de estilo) y mantiene título/h1.
- Si `fetchStyles` rechaza, la ficha sale con slugs y la lista de conciertos se pinta igualmente.
- Grupo sin conciertos: mensaje `noConcertsBand`, ficha presente, sin calendario.
- Slug inexistente: `document.title === notFoundTitle`, texto `bandNotFoundText`, enlace `a[data-link][href="/"]`, ficha vacía y sin listado vacío intermedio (extender el test "unknown band never paints the empty listing first").
- Navegar de band a home vacía la ficha (sin restos).
- `tests-js/i18n.test.js`: paridad de claves ES/EN (ya existe; debe seguir en verde con las claves nuevas).
- `tests-js/english-code.test.js`: comentarios/identificadores del código en inglés.

## Datos externos
No hacen falta; no interviene el `investigador`.

## Riesgos y dudas
- Colocar la ficha antes del listado requiere un contenedor nuevo en `index.html`; alternativa más simple: que `renderList` reciba un `header` opcional (nodo) y lo inserte al principio. Elegir la alternativa con menos cambios de DOM estático (preferible la segunda si `static-assets`/`build-config` tests se quejan).
- `readFilters` en la ruta band: los filtros de ciudad/mes siguen funcionando; el de estilo no aplica en `band` (ignorado). Confirmar que no aparece el selector de estilo en esa ruta (`styles` no se pasa a `loadOptions`).
- El 404 de la SPA devuelve HTTP 200 desde el Worker; no es objetivo de este ticket (SEO) cambiarlo.
- Foco: tras navegar por enlace, `finish()` mueve el foco al h1; la ficha no debe quitarlo.
