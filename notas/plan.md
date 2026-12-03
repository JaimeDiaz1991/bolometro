# Plan BOLO-28: Front con router, estado por ruta y sin «Itaca Band» fijo

## Objetivo
Que el front pinte según la ruta (`/`, `/bands/:slug`, `/styles/:slug`) con un router mínimo de History API, que el Worker sirva el `index.html` en esas rutas (fallback SPA), que título y `<meta>` sean dinámicos y que `web/` no mencione «Itaca» (salvo fixtures).

## Estado actual (hallazgos)
- `web/src/main.js` hace `loadAndRender(listing)` una sola vez. `app.js` llama a `fetchConcerts()`, que usa `/api/concerts` sin parámetros. No hay router.
- `app.js` guarda los filtros ciudad/mes en `location.search` con `replaceState` y escucha `popstate` y `hashchange`. El router debe convivir con esto: la ruta es el `pathname`, y los filtros y el ancla siguen en `search` y `hash`.
- `worker/index.js` solo maneja `/api/*`. El resto va a `env.ASSETS.fetch`. `wrangler.jsonc` tiene `run_worker_first: ["/api/*"]`, así que `/bands/x` ahora da 404 de assets, o el `index.html` según `not_found_handling`, que no está configurado.
- Itaca aparece en `web/index.html` (descripción, og/twitter, `<title>`, `<h1>`), en `web/public/manifest.webmanifest` (name y description), en `web/src/locales/{es,en}.json` (`pageTitle`, `heading`, `metaDescription`) y en un comentario de `web/src/ics.js:150`.
- Tests que mencionan Itaca:
  - Fixtures legítimos, que se dejan: `ics`, `share*`, `directions`, `add-to-calendar`, `view`, `concerts`, `worker*`, `tests/test_concerts.py` y `data/bands/itaca-band.json`.
  - A ajustar: `tests-js/i18n.test.js:174-176`, `language-switcher.test.js:22,56,59,144` y `tests/test_project.py:47`.
  - `head-meta.test.js` exige que `og:title` y `twitter:title` sean iguales a `es.pageTitle` y que `<title>` también.
  - `worker-architecture.test.js` exige que `worker/index.js` no nombre ningún grupo. El Worker nuevo debe seguir genérico.
- El comentario de `ics.js:150` pone «itaca-band-...» como ejemplo. Cámbialo por un slug genérico (`band-slug-burgos-...`), porque `grep -ri itaca web/` debe quedar vacío.

## Pasos
1. **Locales con `{{band}}`.** En `es.json` y `en.json`:
   - Cambia `pageTitle`, `heading` y `metaDescription` a textos genéricos de portada: «Bolómetro · Próximos conciertos» y «Próximos conciertos».
   - Añade claves con interpolación: `bandTitle` («Bolómetro · Próximos conciertos de {{band}}»), `bandHeading`, `bandDescription`, `styleTitle`, `styleHeading` y `styleDescription` (con `{{style}}`), y `notFoundTitle` y `notFoundHeading`.
   - Añade también las claves de las secciones «Grupos relacionados» y «Estilos», y el enlace «Volver al inicio».
   - Mismas claves en es y en en (`test_locales_have_same_keys`).
   - Verificación: tests de i18n, con una interpolación comprobada en es y en en.
2. **`web/index.html` y manifest.** Quita Itaca del `<meta description>`, de og/twitter, de `<title>` y del `<h1>`, con textos genéricos de Bolómetro. Haz lo mismo con `manifest.webmanifest`. Las rutas de assets del HTML deben ser absolutas (`/src/main.js`, `/logo.svg`, `/favicon...`) para que funcionen bajo `/bands/x`. Ya lo son.
3. **`web/src/router.js` (nuevo, puro y testeable).**
   - `parseRoute(pathname)` devuelve `{name:"home"}`, `{name:"band", slug}`, `{name:"style", slug}` o `{name:"notfound"}`. Decodifica con try/catch, tolera la barra final y no acepta slugs vacíos.
   - `navigate(path)` hace `history.pushState` y dispara el repintado.
   - `startRouter(onRoute)` intercepta clics en `<a data-link>` del mismo origen (sin modificadores ni `target`) y escucha `popstate`.
4. **`web/src/api.js`.** Añade `fetchBand(slug)` (`/api/bands/:slug`), `fetchStyles()`, `fetchBands()` y `fetchConcerts({band, style})`, que construye la query. Mantiene `FetchError` y distingue el 404 con `kind:"notfound"`. Conserva la firma actual de `fetchConcerts()` sin argumentos para no romper `api.test.js`.
5. **Estado por ruta en `app.js` y `main.js`.**
   - `main.js` arranca el router y llama a `renderRoute(route)`.
   - Portada: `/api/concerts` de todos los grupos, más una lista de estilos y grupos con enlaces `data-link`.
   - `/bands/:slug`: concerts de `fetchBand` más el bloque «relacionados» (enlaces a `/bands/<slug>`). Tiene título, `<h1>` y metas con `{{band}}`.
   - `/styles/:slug`: `fetchConcerts({style})` con el nombre del estilo sacado de `/api/styles`.
   - Slug desconocido: vista 404 con enlace a inicio y `document.title` propio.
   - Cada carga usa el contador `loadIds` que ya existe, para que una navegación rápida no pinte datos viejos. Los filtros ciudad/mes siguen en `search` y se reinician al cambiar de ruta.
   - Foco: al navegar, mueve el foco al `<h1>` o a `#main`, y deja `aria-busy` como está ahora.
   - El `artist` que usan ics, share y directions sale de `concert.band.name` o del `artist` de la respuesta. Hay que revisar `view.js` para que, en la portada con varios grupos, `artist` sea por concierto.
6. **Meta dinámicos (`web/src/head.js`, nuevo).** `setHead({title, description, path})` actualiza `document.title`, `meta[name=description]`, `og:title`, `og:description`, `og:url`, `twitter:title` y `twitter:description`, y la `canonical` si existe. `applyStaticTranslations` y el cambio de idioma deben volver a llamar a `setHead` con la ruta actual, para que no se pierda el `{{band}}`. Sigue sin `innerHTML` y sin script inline.
7. **Fallback SPA en el Worker.**
   - En `worker/index.js`, si el método es GET o HEAD y el `pathname` coincide con `/`, `/bands/<slug>` o `/styles/<slug>` (sin punto, para no atrapar assets), pide `/index.html` a `env.ASSETS` (`new Request(new URL("/index.html", url), request)`) y devuelve esa respuesta con 200.
   - Para `/bands/<slug>` solo sirve el `index.html`. Si el slug no existe, deja que el front pinte el 404, y no mires el repositorio en el fallback.
   - Mantén el Worker libre de nombres de grupos (`worker-architecture.test.js`).
   - Alternativa si ASSETS ya hace el fallback: `assets.not_found_handling: "single-page-application"` en `wrangler.jsonc`. Con `run_worker_first` solo en `/api/*` eso cubre las rutas sin tocar el código. El programador debe elegir una de las dos opciones y probar cuál funciona con `wrangler dev`. La opción preferida es el fallback explícito en el Worker, porque se puede testear en vitest.
8. **Retirar Itaca.** Pasos 1, 2 y el comentario de `ics.js`. Después, `grep -ri itaca web/` debe salir vacío.
9. **Ajustar tests existentes.** `i18n.test.js` y `language-switcher.test.js` (nuevo texto genérico y ejemplo con `{{band}}`) y `tests/test_project.py:47` (comprobar «Próximos conciertos» sin Itaca, y que `index.html` no contenga «itaca»). Los fixtures de otros tests se quedan.
10. **Tests nuevos (vitest, happy-dom).**
    - `router.test.js`: `parseRoute` (casos válidos, barra final, `%` mal codificado, rutas desconocidas) y la interceptación de clics con `pushState`.
    - `head.test.js`: título y metas por ruta e idioma, con `{{band}}` en es y en.
    - `app-routes.test.js`: con un fetch simulado, home, banda, estilo y 404 pintan lo esperado. Una carga antigua no pisa a la nueva. Cambiar de idioma conserva el nombre de la banda en el título.
    - `api.test.js`: `fetchBand`, `fetchStyles`, query de `fetchConcerts` y el `kind` del 404.
    - `worker.test.js` y `worker-api.test.js`: `/bands/x` y `/styles/y` devuelven el `index.html` de los assets simulados. `/assets/x.js` y `/favicon.svg` no se reescriben. `/api/desconocido` sigue dando 404 JSON. El POST a una ruta SPA no se reescribe.
    - `head-meta.test.js`: cambia la igualdad con `es.pageTitle` si hace falta y añade que `index.html` no tiene «itaca».
    - Un test que haga grep en `web/` (salvo `node_modules` y `dist`) y falle si encuentra «itaca».
11. **Documentación.** Actualiza la sección Estructura de `CLAUDE.md` (router, rutas y fallback). `data/README.md` no cambia.
12. **Verificación final.** `python3 -m pytest -q`, `npm test`, `npm run build` y `grep -ri itaca web/`. Si es posible, `npm run dev` y comprobar a mano `/`, `/bands/itaca-band`, `/styles/<x>` y `/bands/no-existe`, con recarga directa en cada una.

## Datos reales
No hacen falta datos nuevos de internet, así que no interviene el `investigador`. Se usan `data/bands/itaca-band.json` y `data/styles.json`, que ya están en el repo. En los tests hay que usar fixtures con otros nombres de grupo, para probar que nada está fijo.

## Riesgos y dudas
- `run_worker_first` solo cubre `/api/*`. Hay que confirmar que el fallback del Worker (o `not_found_handling`) no rompe los assets hasheados de Vite ni `/favicon.svg`. El filtro por «sin punto en el último segmento» lo evita.
- Con una sola SPA, `og:*` son estáticos para los rastreadores sin JS (`index.html` dice que los crawlers no ejecutan JS). Los meta dinámicos solo valen para el navegador. Se puede reescribir el HTML en el Worker con `HTMLRewriter`, pero queda fuera de este ticket. Hay que avisar al orquestador.
- La portada con varios grupos exige que `artist` sea por concierto (`concert.band.name`). Hay que revisar `view.js`, `ics.js` y `share.js`, que hoy usan un `artist` global.
- `popstate` y el estado de filtros: no registrar listeners duplicados al cambiar de ruta. Ya hay WeakMaps para eso.
- No hay definición de la UI de listas de grupos y estilos. Mantenerla mínima: lista de enlaces, sin diseño nuevo, salvo reutilizar el CSS existente.
- Los tests que dependen de `data/` real (`worker-api`) usan «itaca-band». Es un fixture legítimo y los criterios lo permiten.
