# Plan BOLO-39: Grupos favoritos (sin login, localStorage)

## Objetivo
Permitir marcar grupos como favoritos, guardados solo en el navegador (localStorage), con página `/favorites`, filtro «Solo favoritos» en la agenda y eventos de analítica anónimos locales, sin tocar datos ni servicios externos.

## Decisiones de diseño (acotadas)
- Todo en cliente. El Worker solo cambia para servir `index.html` en `/favorites` (noindex) y no meterla en el sitemap. NO se añade `?bands=` a la API: el filtro «Solo favoritos» filtra en cliente por `c.bandSlug` (el listado ya trae `band.slug`); el servidor devuelve todo igualmente y se cachea mejor.
- Código y comentarios en inglés (lo exige `tests-js/english-code.test.js`); textos de UI en `es.json`/`en.json`. Nada de `innerHTML`.
- Un único almacén de estado en `favorites.js`; la UI se suscribe y repinta.

## Pasos (cada uno verificable)
1. `web/src/favorites.js` (puro + localStorage inyectable, como `i18n.js`):
   - `KEY = "bolometro.favorites.v1"`; formato `{ v: 1, slugs: [...] }`; lectura tolerante (JSON roto, tipos erróneos, duplicados, no-strings -> lista vacía/saneada).
   - API: `list()`, `has(slug)`, `add(slug)`, `remove(slug)`, `toggle(slug)` -> `{ ok, favorite }`, `status()` ("ok" | "error": localStorage no disponible o `setItem` lanza cuota/privado; en error se mantiene copia en memoria para la sesión), `subscribe(fn)` -> unsubscribe, `prune(knownSlugs)` (elimina slugs huérfanos; solo si la lista de grupos cargó bien; no llamar con lista vacía por fallo).
   - Escucha `window` evento `storage` (clave = KEY o `null`) para recargar y notificar (sincroniza pestañas).
   - Límite razonable (p. ej. 200 slugs) y slug validado `^[a-z0-9-]+$`.
2. `web/src/analytics.js`: `track(name, props)` que hace `document.dispatchEvent(new CustomEvent("bolometro:analytics", { detail: { name, ...props } }))` y llama a un hook opcional `window.bolometroAnalytics?.(detail)` dentro de try/catch. Solo nombres fijos (`favorite_add`, `favorite_remove`, `favorite_undo`, `favorites_view`, `favorites_filter_toggle`) y `source` ("band"|"concert"|"directory"|"favorites"); nunca slug ni datos personales (decisión: sin slug para ser anónimo). Sin red, sin cookies.
3. `web/src/favorite-button.js`: `renderFavoriteButton({ slug, name, source })` -> `<button type="button" class="fav" aria-pressed aria-label>`:
   - aria-label via i18n: «Añadir {{name}} a favoritos» / «Quitar {{name}} de favoritos»; `aria-pressed` refleja el estado.
   - No solo color: icono distinto (corazón relleno vs contorno, glifos de texto/SVG creado con `createElementNS`) + texto visible o `title`; área mínima 44x44 en CSS.
   - Al pulsar: `toggle`, `track`, toast (paso 4); se suscribe a `favorites` para actualizar todos los botones del mismo slug (y pestañas vía `storage`). Suscripciones limpiadas cuando el nodo se desconecta (usar un único listener global que recorre `document.querySelectorAll("button.fav[data-slug]")` y actualiza; evita fugas).
4. `web/src/toast.js`: `showToast({ message, actionLabel, onAction, ms = 5000 })` en un contenedor único `#toast` con `role="status"` (creado por JS al arrancar, existe antes de cambiar el texto); botón «Deshacer» (foco alcanzable por teclado, pausa el temporizador en `focusin`/`hover`); `showError(message)` para fallo de guardado (más duradero, `role="alert"` separado o mismo contenedor con clase error). Nota discreta fija «Los favoritos se guardan en este dispositivo y navegador» (en `/favorites` y en el primer toast de añadir).
5. Integrar botón corazón:
   - Ficha del grupo: en `renderBandCard` (`render.js`) junto al h2.
   - Tarjetas de concierto: en `concertItem` (`render.js`) dentro de `.band`/acciones cuando `c.bandSlug && c.artist`; en la ficha de grupo (`linkBands=false`) no se repite (ya está en la ficha).
   - Listados de grupos: `renderDirectory` (`render.js`), un botón por `li`. El «listado de búsqueda» = directorio filtrado por estilo y estilo/related en `app.js` (`relatedSection` también).
6. Router: `parseRoute("/favorites")` -> `{ name: "favorites" }`; `pathOf` en `head.js` -> `/favorites`; `texts()` en `head.js` con claves `favoritesTitle/Heading/Description`; en `applyHead` añadir/quitar `<meta name="robots" content="noindex">` para esa ruta (y quitarlo en las demás).
7. Página `/favorites` en `app.js` (`renderRoute`, rama `favorites`): lee `list()`, pide `api.fetchBands()` (`prune` con los slugs conocidos) y `api.fetchConcerts()`; pinta `renderFavorites` (nueva función en `render.js` o fichero `favorites-view.js`): lista de favoritos (nombre, enlace, botón quitar) + próximos conciertos de esos slugs con `renderList` filtrando por slug; estado vacío con texto explicativo y sugerencias (hasta 5 grupos del directorio, enlaces + botón corazón); nota de almacenamiento local; si `status()==="error"` aviso visible. Repinta al cambiar favoritos (suscripción) para que quitar uno lo retire de la lista (con Deshacer vía toast).
8. Enlace «Mis favoritos» en cabecera: `web/index.html` añade `<nav class="site-nav"><a href="/favorites" data-link data-i18n="favoritesLink">Mis favoritos</a> <span id="fav-count"></span></nav>` bajo `.lang`; contador actualizado por suscripción (texto, no solo color); `applyStaticTranslations` ya lo traduce; `aria-current="page"` en la ruta activa (en `main.js`).
9. Filtro «Solo favoritos» en la agenda (home): checkbox/botón `aria-pressed` en `renderFilters` (`render.js`), estado `state.filters.onlyFavorites` en `filters.js` (`readFilters/writeFilters` con `?fav=1`, `NO_FILTERS`, `hasFilters`, `filterConcerts(concerts, filters, favSet)`); `opciones` city/month siguen saliendo de la lista completa. Con 0 favoritos: botón deshabilitado o mensaje «Aún no tienes favoritos» (`noFavoritesFilter`). Texto vacío `noConcertsFavorites` en `emptyText`. Reutilizar en `/favorites`.
10. Worker:
    - `worker/index.js`: `const page = ...|favorites`; `pathname === "/favorites"` (con o sin `/` final) sirve `/` de ASSETS y `renderHead(html, { noindex: true, title, description })` (nuevo `pageMeta` ruta `favorites` en `seo.js` con título/descr. fijas en español y canonical `/favorites`). No toca `buildSitemap` (se queda excluida); `robots.txt` sin cambios (no `Disallow`, para que Google vea el noindex).
    - `wrangler.jsonc`: añadir `"/favorites"` a `run_worker_first` y actualizar el comentario; actualizar cabecera de `worker/index.js`.
11. i18n: claves nuevas es/en (mismas variables, lo comprueba `i18n.test.js`): `favoritesLink`, `favoritesTitle`, `favoritesHeading`, `favoritesDescription`, `favoriteAdd` («Añadir {{name}} a favoritos»), `favoriteRemove`, `favoriteAdded`, `favoriteRemoved`, `undo`, `favoritesStorageNote`, `favoritesSaveError`, `favoritesEmpty`, `favoritesSuggestions`, `onlyFavorites`, `noFavoritesFilter`, `noConcertsFavorites`, `favoritesCount`.
12. CSS en `styles.css`: `.fav` 44x44 con foco visible, `.toast`, `.site-nav`, estados claros en tema oscuro (revisar `theme-contrast.test.js` si cubre nuevos colores).
13. Docs: actualizar `CLAUDE.md` (estructura: favorites.js, ruta `/favorites`), comentarios del Worker. VERSION no se toca.

## Archivos a tocar
Nuevos: `web/src/favorites.js`, `web/src/analytics.js`, `web/src/favorite-button.js`, `web/src/toast.js`, (opcional) `web/src/favorites-view.js`.
Modificados: `web/src/render.js`, `app.js`, `router.js`, `head.js`, `filters.js`, `main.js`, `styles.css`, `locales/es.json`, `locales/en.json`, `web/index.html`, `worker/index.js`, `worker/seo.js`, `wrangler.jsonc`, `CLAUDE.md`.

## Tests (vitest, happy-dom)
- `tests-js/favorites.test.js`: clave versionada; add/remove/toggle idempotentes; JSON corrupto y formatos raros -> vacío; `setItem` que lanza -> `status()==="error"` y `ok:false`, memoria en sesión; localStorage inexistente; evento `storage` actualiza y notifica (y ignora otras claves); `prune` quita huérfanos y no vacía con lista vacía; límite y slug inválido.
- `tests-js/favorite-button.test.js`: aria-pressed, aria-label es/en, alterna al pulsar, sincroniza botones del mismo slug, clase/tamaño y glifo distinto, sin `innerHTML` (nombre con `<img onerror>` queda como texto).
- `tests-js/toast.test.js` (fake timers): `role="status"`, desaparece a 5 s, Deshacer revierte y llama `track`, error de guardado visible, pausa en foco.
- `tests-js/analytics.test.js`: emite CustomEvent con `name` y sin slug; hook que lanza no rompe.
- `tests-js/router.test.js` (ampliar): `/favorites` y `/favorites/`; `/favorites/x` -> notfound. `head.test.js`: título, canonical y noindex en favoritos y su retirada al salir.
- `tests-js/filters.test.js` / `filters-render.test.js`: `?fav=1` lectura/escritura, `filterConcerts` por slug, deshabilitado sin favoritos, texto vacío.
- `tests-js/render.test.js` / `band-card.test.js`: corazón presente en ficha, tarjeta (solo con `linkBands`) y directorio.
- `tests-js/app-routes.test.js`: ruta favorites con vacío+sugerencias, con favoritos, prune de huérfanos, fallo de `fetchBands` no rompe.
- `tests-js/worker.test.js` / `worker-seo.test.js`: `/favorites` devuelve index.html con `noindex`, sitemap no la contiene, `run_worker_first` de `wrangler.jsonc` incluye `/favorites` (`build-config.test.js`).
- `i18n.test.js` ya valida paridad es/en; `english-code.test.js` cubre código nuevo.
- Verificación final: `python3 -m pytest -q` y `npm test`, `npm run build`.

## Datos reales
No hacen falta; no interviene el `investigador`.

## Riesgos y dudas
- Slugs huérfanos si un grupo desaparece: `prune` solo tras `fetchBands` correcto; si falla, no se borra nada.
- Safari privado / cookies bloqueadas: `localStorage` lanza; se cubre con estado de error y aviso.
- `renderList` repinta todo el DOM al filtrar: los botones deben leer el estado en cada pintado (no cachear) y el foco tras el repintado debe restaurarse en el control usado.
- `aria-live` en `#listing` (polite) y toast `role="status"` pueden anunciar doble; el toast va fuera de `#listing`.
- Privacidad/analítica: no incluir slug en eventos; sin servicios externos (decisión explícita; si el equipo quiere el slug, requiere consentimiento).
- Alcance: sin exportar/importar favoritos ni sincronización entre dispositivos (fuera de ticket); `?bands=a,b` en la API queda descartado salvo petición expresa.
- Los textos del ticket de Jira «Mis favoritos» y el icono deben revisarse por el revisor en contraste y teclado.
