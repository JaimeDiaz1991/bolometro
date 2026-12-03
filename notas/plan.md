# Plan BOLO-29: UI de directorio de grupos y filtros por estilo y ciudad

## Objetivo
Que la portada `/` muestre un directorio de todos los grupos (con sus estilos) y los conciertos agregados, con filtros de estilo, ciudad y mes (absorbe BOLO-9) que se reflejen en la URL, accesibles y usables en móvil.

## Estado actual (hallazgos)
- `app.js` `renderRoute` (home) ya pide `fetchBands()`, `fetchStyles()` y `fetchConcerts()`, pero `paintExtras` solo pinta enlaces planos «Grupos» y «Estilos» DEBAJO del listado, en `<nav id="extras">`. No hay directorio visual ni filtro por estilo.
- `render.js` `renderList` ya tiene filtros de ciudad y mes en cliente (`filters.js`, URL `?ciudad=&mes=`, `role=search`, contador `aria-live`, foco devuelto al select tras repintar, botón «Quitar filtros»). Solo se muestran con 2 o más conciertos.
- `/api/concerts?style=` ya incluye los estilos descendientes. `/api/bands` devuelve `{slug,name,styles:{primary,secondary}}`. `/api/styles` devuelve `{slug,name:{es,en},parent}`. El Worker NO se toca.
- Los conciertos de la API llevan `band:{slug,name}` pero no estilos. Por eso el filtro de estilo se resuelve en el servidor (`?style=`) y no en el cliente: así no se duplica el árbol de estilos.
- `view.js` `toViewModel` ya pone `artist = c.band.name` por concierto. Los conciertos agregados no muestran el grupo como enlace (`concertItem` no enlaza al grupo).

## Diseño
- Filtro de estilo: `<select id="filter-style">` en el mismo formulario `filters` (primero: estilo, ciudad, mes). Valor en URL: `?estilo=<slug>` (junto a `ciudad`/`mes`). Al cambiarlo se hace `fetchConcerts({style})` y se repinta. Las opciones de ciudad y mes se calculan sobre la lista SIN filtro de estilo (guardada aparte), para que no desaparezcan opciones y para que `sanitizeFilters` no borre la ciudad al cambiar de estilo.
- Directorio de grupos en la portada: sección `<section aria-labelledby>` con `<h2>` «Grupos» y `<ul>` de tarjetas (enlace al grupo, `data-link`, más sus estilos como texto). Con filtro de estilo activo, solo se listan los grupos de ese estilo: se deduce de los grupos de la lista filtrada de conciertos, más los que casan por `styles` en `/api/bands` (primario o secundario, o descendiente: se resuelve pidiendo `fetchBands()` y filtrando por el set de slugs que devuelve `/api/concerts?style=` más el estilo exacto; ver riesgos).
- Se sustituye la sección «Grupos» de `paintExtras` por el directorio (se elimina el duplicado). «Estilos» se queda como chips-enlace a `/styles/:slug` (objetivo táctil mínimo 44 px).
- En cada concierto agregado, el nombre del grupo pasa a ser un enlace `a[data-link]` a `/bands/:slug` (necesita `bandSlug` en el view model de `view.js`).
- Los filtros se muestran siempre en la home aunque haya un solo concierto (para poder quitar el de estilo). En `/bands/:slug` se mantiene el comportamiento actual.

## Pasos (cada uno verificable; tests primero)
1. `filters.js`: añadir `style` a `NO_FILTERS`, `readFilters` (`estilo`, solo si encaja con `^[a-z0-9-]+$`), `writeFilters`, `hasFilters`. `filterConcerts` ignora `style` (lo resuelve el servidor). `sanitizeFilters` acepta `{styles}` en las opciones y descarta un estilo desconocido. Test: `tests-js/filters.test.js`.
2. `api.js`: `fetchConcerts({band, style, city})` ya admite style. Test en `tests-js/api.test.js` de que la URL lleva `style=` y `encodeURIComponent` correcto (no cambia código si ya pasa).
3. `view.js`: añadir `bandSlug` a cada concierto del view model. Test en `tests-js/view.test.js`.
4. `render.js`: nuevo `renderDirectory(bands, styles, activeStyle)` y selector de estilo en `renderFilters` (etiqueta «Estilo», opción «Todos los estilos», nombres según idioma). Grupo enlazado en `concertItem`. Todo con `createElement`/`textContent`, sin `innerHTML`. Tests: `tests-js/filters-render.test.js` (select de estilo con label asociado, opciones en es y en en, cambio dispara `onFilters` y foco vuelve a `#filter-style`) y `tests-js/render.test.js` (enlace al grupo, directorio, estado vacío).
5. `app.js`: en la home leer `filters.style` de la URL; si existe, `fetchConcerts({style})`. En cambio de estilo, recargar y repintar conservando ciudad y mes. Mantener `routeIds`/`loadIds` (solo pinta la última carga) y `aria-busy`. Tests en `tests-js/app-routes.test.js`: `?estilo=punk` pide `fetchConcerts({style:"punk"})`; estilo desconocido se ignora sin romper; combinación estilo+ciudad; fallo al cambiar de estilo conserva el último listado con aviso (`renderStaleNotice`).
6. `i18n` (`es.json` y `en.json`, mismas claves; lo vigila `i18n.test.js`): `filterStyle` («Estilo»/«Style»), `allStyles` («Todos los estilos»/«All styles»), `noConcertsStyle`, `noConcertsStyleCity` (o plantilla única con partes), `directoryHeading` («Grupos»/«Bands»), `directoryCount_one/_other` («{{count}} grupo»), `bandStyles` («Estilos: {{styles}}»), `viewBand` para el `aria-label` del enlace si hace falta. Reutilizar `clearFilters`, `filtersLabel`.
7. `styles.css`: directorio en rejilla de 1 columna en móvil y `repeat(auto-fill, minmax(16rem, 1fr))` en pantallas anchas; `.filters` ya es `flex-wrap` con `flex: 1 1 10rem`. Enlaces, chips, selects y botón con `min-height: 44px`. Colores solo con las variables existentes (lo vigila `theme-contrast.test.js`). Sin scroll horizontal a 320 px.
8. Comprobación: `npm test`, `python3 -m pytest -q`, `npm run build`. Revisión manual a 360 px y con teclado.

## Accesibilidad
- Cada select con `<label for>` visible; el formulario mantiene `role="search"` y `aria-label`.
- El contador `p.count[aria-live=polite]` anuncia los cambios de filtro; el directorio vacío y «sin conciertos» usan `p.empty`. Con el estilo cambiado, el contador anuncia también el número de grupos.
- Tras repintar por un cambio, el foco vuelve al control que lo provocó (`#filter-style`, `#filter-city`, `#filter-month`). «Quitar filtros» devuelve el foco a `#filter-style`.
- Navegación entre rutas: el foco va al `<h1>` (ya existe). El directorio usa `<h2>` y listas reales (`ul/li`); el enlace al grupo tiene texto visible (no solo `aria-label`).
- Objetivos táctiles de 44 px; sin `innerHTML` con datos ni `<script>` inline.

## Tests que demuestran que funciona
`tests-js/filters.test.js`, `filters-render.test.js`, `render.test.js`, `view.test.js`, `app-routes.test.js`, `api.test.js`, `i18n.test.js` (paridad es/en), `english-code.test.js` (código en inglés), `theme-contrast.test.js`. Python no cambia, pero hay que pasar `pytest`.

## Datos de internet
No hacen falta. Se usan `data/bands/*.json` ya indexados.

## Riesgos y dudas abiertas
- Grupos filtrados por estilo con descendientes: el directorio no puede calcularlo sin el árbol de estilos. Opciones: (a) derivarlo de los `band.slug` de los conciertos devueltos, pero un grupo sin conciertos próximos desaparecería; (b) usar `parent` de `/api/styles` en el cliente (función pura en `filters.js`, con test). Se propone (b) porque `/api/styles` ya trae `parent`. Que el programador confirme que la forma `{slug,name,parent}` coincide con `worker/repository.js` y los datos.
- Una vez cambie el estilo, las opciones de ciudad y mes salen de la lista completa: hay que guardarla en `app.js` (una petición extra solo cuando hay `?estilo=` en la carga inicial).
- Con muchos grupos, el directorio puede alargar la portada: se pone antes del listado pero el contador y los filtros quedan arriba. Si molesta, `<details>` plegable en móvil (no se hace ahora).
- `worker-architecture.test.js` exige que el Worker no nombre grupos: no se toca el Worker. `english-code.test.js` obliga a nombres de código en inglés (`bandSlug`, `renderDirectory`).
