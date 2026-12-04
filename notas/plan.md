# Plan BOLO-45: pantalla "Mis grupos favoritos" y filtro "Solo favoritos"

## Objetivo
Que `/favorites` y el filtro `?fav=1` de la agenda usen la API de BOLO-43 (`/api/bands?ids=`, `/api/concerts?bandIds=`), limpien `notFound` del almacenamiento y muestren tarjeta completa con skeletons.

## Ya existe (no rehacer)
- Ruta `/favorites`, enlace en el menú (`web/index.html`, `favoritesLink`), `noindex`, nota "se guardan en este dispositivo" (`favoritesStorageNote`).
- Store con `subscribe`, evento `storage` entre pestañas, `prune`; botón quitar con deshacer.
- Estado vacío con 5 sugerencias (sale de `/api/bands`).
- Botón "Solo favoritos" y `?fav=1`; hoy filtra en cliente con `filterConcerts` (todos los conciertos + slugs locales).

## Falta realmente
1. `api.js`: `fetchBands` no admite `ids`; `fetchConcerts` no admite `bandIds`. Hoy `/favorites` pide TODAS las bandas y TODOS los conciertos.
2. Limpieza por `notFound`: hoy `prune(knownSlugs)` usa la lista completa de bandas. Hay que quitar los slugs de `notFound`.
3. Tarjeta del favorito: falta imagen y enlace a entradas. El próximo concierto sale de filtrar conciertos; con `?ids=` viene en `nextConcert` (`date, city, venue, ticket_url`).
4. Skeletons: la página usa `renderLoading` genérico; falta skeleton propio de la lista de favoritos (y del filtro al recargar).
5. Filtro "Solo favoritos" en agenda: pasar a `GET /api/concerts?bandIds=<slugs>` y a leer `notFound`. Estado vacío propio: ya hay `noFavoritesFilter` y `noConcertsFavorites`; comprobar que cubre favoritos sin conciertos próximos y bandIds vacío (no pedir a la API, mostrar vacío directamente).
6. Sincronización: la vista ya repinta con `subscribe`, pero con datos cargados una sola vez. Un favorito añadido en otra pestaña no tiene datos -> hay que volver a pedir `?ids=` cuando cambie el conjunto de slugs (con debounce y control de carrera).

## Pasos
1. `web/src/api.js`: `fetchBands({ ids } = {}, fetchFn)` (compatible con `fetchBands(fetchFn)` actual; `ids` vacío => no hace fetch, devuelve `{bands:[], notFound:[]}`; `encodeURIComponent` por slug y `,`) y `fetchConcerts({ bandIds })` (mismo tratamiento; vacío => `{concerts:[], notFound:[]}`). Máx. 100 slugs por petición: trocear en lotes de 100 y fusionar (el store admite 200).
2. `web/src/favorites.js`: añadir `removeMany(slugs)` (un solo save/notify) o reutilizar `prune` invertido (`dropUnknown(notFound)`). Solo borra slugs que sigan en la lista; no borra si la petición falló.
3. `web/src/app.js` `renderFavoritesRoute`: pedir `api.fetchBands({ ids: favorites.list() })` (ya no `fetchConcerts()` global); aplicar `notFound` -> limpieza; repetir al cambiar la lista (salvo cuando solo se quitó un slug: basta repintar sin red). Si falla la red, mostrar error con reintento y conservar los favoritos.
4. `web/src/favorites-view.js`: dibujar cada favorito con imagen, nombre (enlace), próximo concierto (fecha, ciudad) y enlace "Entradas" usando `ticketAction` (solo https, `rel="noopener noreferrer"`), y botón quitar. Imagen: la API no tiene campo de imagen ni hay en `data/`; decisión: avatar generado con la inicial del nombre (CSS, `aria-hidden`), sin imágenes externas. Si más adelante hay `image_url` (https), usarlo con `<img alt="" loading="lazy">`. Sección de conciertos de favoritos: alimentarla con `/api/concerts?bandIds=` (paso 5) en vez de filtrar el listado global.
5. Filtro de la agenda (`app.js` home + `render.js`): con `onlyFavorites`, pedir `fetchConcerts({ bandIds: favorites.list(), style })`; aplicar `notFound`; recargar al cambiar favoritos o al activar/desactivar el filtro; mantener estado vacío propio.
6. Skeleton: `renderFavoritesSkeleton(container, n)` (reusa clases `skeleton*` de `render.js`, `aria-hidden`, `aria-busy`), usado al cargar `/favorites` y al recargar el filtro. CSS en `web/src/` donde estén los estilos actuales.
7. i18n: nuevas claves `favoritesTickets`/reuso de `tickets`, `favoritesRemove` si hace falta, en `es.json` y `en.json` (tests de paridad de claves ya existentes deben seguir pasando).
8. `docs/openapi.yaml`: sin cambios (ya documenta `ids`, `bandIds`, `notFound`). Actualizar CLAUDE.md (bloque Favoritos) con una línea.

## Tests (vitest, `tests-js/`)
- `api.test.js`: URL de `fetchBands({ids})` y `fetchConcerts({bandIds})`; vacío => sin fetch; más de 100 => 2 peticiones fusionadas; compatibilidad con la firma antigua; error `offline`/`server`.
- `favorites.test.js`: limpieza de `notFound` (solo los slugs listados, persiste, notifica una vez; lista vacía de notFound no hace nada).
- `favorites-view.test.js`: tarjeta con avatar, nombre, fecha, ciudad y enlace de entradas (https; `http:`/`javascript:` se descartan; "agotado" se respeta); sin `nextConcert` -> "sin próximos"; skeleton visible mientras carga y retirado al terminar; vacío con sugerencias; quitar actualiza la lista y deshacer la restaura.
- `app-favorites.test.js` (nuevo, con `api` falso): `/favorites` llama a `fetchBands` con `ids` y NO a `fetchConcerts()` global; `notFound` borra de localStorage; evento `storage` desde otra pestaña añade un favorito y dispara nueva petición; carrera: respuesta antigua no pinta.
- Test del filtro: con `?fav=1` se llama a `fetchConcerts({bandIds})` y solo salen conciertos de favoritos; sin favoritos no hay petición y sale `noFavoritesFilter`; favoritos sin conciertos -> `noConcertsFavorites`.
- Seguridad: nada de `innerHTML`; el test de DOM comprueba que un nombre con `<img onerror>` se pinta como texto.
- Verificación final: `npm test` y `python3 -m pytest -q`.

## Datos reales
No hacen falta; el investigador no interviene.

## Riesgos y dudas
- Imagen: no existe en la API ni en `data/`. Se propone avatar con inicial; si se quiere foto real, es otro ticket (campo `image_url` en datos + Worker + OpenAPI + licencias).
- Límite 100 slugs por petición frente a 200 favoritos: se trocea; alternativa sería subir el límite en el Worker (fuera de alcance).
- `bandIds` largos (100 slugs) pueden dar URL de ~2 KB: aceptable.
- Caché `s-maxage` en `/api/*`: la lista de favoritos es por usuario, pero la URL ya la distingue; no se filtran datos personales (la analítica sigue sin enviar slugs).
- Cambiar de 1 petición global a peticiones por lista puede dar más parpadeo al añadir favoritos; mitigado repintando sin red al quitar.
- Los favoritos ya no aparecerían en la agenda si el Worker rechaza slugs inválidos (400): el store ya valida `^[a-z0-9-]+$`.
