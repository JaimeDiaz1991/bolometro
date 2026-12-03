# Plan BOLO-31: UI de grupos relacionados y páginas de estilo /styles/:slug

## Objetivo
Dejar una navegación cruzada coherente y testeada grupo <-> estilo <-> relacionados, completando lo que falta en `/styles/:slug` y en el bloque de relacionados de `/bands/:slug`.

## Estado actual (ya existe, no rehacer)
- `router.js`: rutas `band` y `style`. `head.js`: título, h1 y metas por ruta, incluido `style`.
- `app.js` `renderRoute`: la ruta `band` usa `fetchBand` (incluye `related`) y pinta enlaces a `/bands/:slug` en `paintExtras`. La ruta `style` filtra conciertos con `fetchConcerts({style})` y lista el resto de estilos.
- `render.js` `renderBandCard`: enlaces grupo -> estilos. `renderDirectory`: enlaces a grupos con sus estilos (solo en home).
- Worker: `/api/bands/:slug` devuelve `related` (`{slug,name,styles}`) y `/api/bands/:slug/related` devuelve `score` y `reasons`. No hace falta tocarlo.

## Huecos que cubre este ticket
1. La página de estilo no lista los grupos de ese estilo (solo conciertos), así que falta el enlace estilo -> grupo.
2. La página de estilo muestra todos los demás estilos, sin jerarquía. Hay que enlazar estilo padre y subestilos (campo `parent` de `/api/styles`) y no mezclar estilos sin relación.
3. Los relacionados son solo nombres. Hay que mostrar sus estilos como enlaces a `/styles/:slug` y, si es sencillo, un motivo legible. Se deriva de `reasons` y exige usar `/api/bands/:slug/related`. Es opcional y se decide en el paso 4.
4. La página de estilo no tiene estado vacío propio ni enlace de vuelta (home o estilo padre).

## Pasos (cada uno verificable)
1. `web/src/app.js`, ruta `style`: pedir también `fetchBands()` (secundario, con `.catch(() => null)` como en home). Pasar a `extrasData` los grupos del estilo con `bandsWithStyle(bands, styles, slug)`, que ya incluye descendientes, y pintarlos con `renderDirectory`. Test: `/styles/rock` lista `/bands/los-dos`, porque punk desciende de rock.
2. `paintExtras`: para la ruta `style`, sustituir la lista plana por tres bloques: "Estilo padre" (enlace si hay `parent`), "Subestilos" (hijos directos) y los grupos del paso 1. Añadir las claves `parentStyle`, `subStyles` y `bandsOfStyle` a `es.json` y `en.json`. Los tests `i18n.test.js` y `english-code.test.js` comprueban la paridad de claves.
3. Relacionados con estilos: ampliar `paintExtras` (o un helper en `render.js`, `renderRelated`) para que cada relacionado sea un enlace a la banda más un `<span class="band-styles">` con los estilos como enlaces `data-link` a `/styles/:slug`, con los nombres resueltos con la lista de `styles` (ya se carga en la ruta band y hoy solo se usa para la ficha). Pasar `styles` a `extrasData` en la ruta band.
4. (Opcional) Motivo del relacionado: solo si el coste es bajo, llamar a `api.fetchRelated(slug)` (nuevo en `api.js`, con `hasList("related")`) y mostrar un texto traducido por `reason` (`same_primary`, `primary_in_secondary`, `shared_secondary:x`, `same_city:x`). Fallo secundario: se queda la lista de `related` de `fetchBand`. Si complica el flujo, dejarlo fuera y anotarlo en `resultado.md`.
5. Estado vacío de estilo: usar `emptyKey` (por ejemplo `noConcertsStyle`) en `loadOptions` de la ruta style y un enlace "Volver al inicio" (`backHome`).
6. Estilos: `web/src/styles.css`, reutilizar clases existentes (`.directory`, `.band-styles`). No usar `innerHTML` con datos ni `<script>` inline. Los enlaces llevan `data-link` para que los intercepte el router.
7. Foco y accesibilidad: al navegar por enlace el foco ya va al `<h1>` (`finish`). Comprobar que los bloques nuevos son `<section>` con `h2`.
8. Actualizar `CLAUDE.md` solo si cambia la estructura. No parece necesario.

## Tests (vitest, `npm test`)
- `tests-js/app-routes.test.js`:
  - style: lista de grupos del estilo, incluidos los de subestilos.
  - style: enlaces a padre y a subestilos, y sin enlace a estilos sin relación.
  - band: cada relacionado muestra sus estilos como enlaces `/styles/:slug`.
  - style con `fetchBands` fallando: los conciertos se ven igual.
  - cambio de idioma (`refreshRoute`): nombres de estilo y etiquetas en inglés.
  - carrera: dos `renderRoute` seguidos, solo pinta el último (ya cubierto, extender con el estilo).
- Test de navegación coherente (`tests-js/router.test.js` o uno nuevo con happy-dom): `startRouter` + `renderRoute` encadenados. Clic en un relacionado -> `/bands/b`. Clic en un estilo de la ficha -> `/styles/x`. Clic en un grupo de la página de estilo -> `/bands/y`. `history.back()` restaura. El foco queda en el h1.
- `tests-js/render.test.js`: helper de relacionados con estilos y sin estilos (lista vacía: sin sección).
- `tests-js/i18n.test.js`: paridad es/en de las claves nuevas.
- (Si se hace el paso 4) `tests-js/api.test.js`: `fetchRelated` con 404 -> `notfound`.
- Comprobación final: `python3 -m pytest -q` y `npm test`.

## Datos reales
No hacen falta. No hay tarea para el `investigador`. Se usan `data/` y los endpoints existentes.

## Riesgos y dudas
- `bandsWithStyle` depende de que `/api/styles` traiga `parent`. Hay que confirmarlo en `worker/repository.js` y `data/` antes del paso 2.
- Una petición más en la ruta style (`/api/bands`). Es secundaria y no debe bloquear los conciertos.
- El motivo de relación (paso 4) añade claves i18n y una llamada extra. Es opcional.
- Las rutas `/styles/:slug` y `/bands/:slug` ya las sirve el Worker con `index.html` (`run_worker_first`), así que no hace falta cambiar el Worker.
- No se toca `VERSION` ni se hace push. Lo gestiona el despachador.
