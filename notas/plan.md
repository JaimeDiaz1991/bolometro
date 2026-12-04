# Plan BOLO-44: Componente botón de favorito

## Objetivo
Cerrar el componente reutilizable del botón de favorito (la mayor parte ya existe por BOLO-39) y verificar que cubre ficha, tarjetas de concierto y resultados de búsqueda con estado coherente entre vistas y pestañas.

## Ya existe (no rehacer)
- `web/src/favorite-button.js`: `<button class="fav">` con `aria-pressed`, `aria-label` dinámico (`favoriteAdd`/`favoriteRemove`), glifo distinto por estado, clase `fav-error`, `fav-pop`, toast con «Deshacer» (5 s), suscripción global a `favorites`, `updateFavoriteButtons()` en cambio de idioma.
- `web/src/favorites.js`: store con `subscribe`, evento `storage` entre pestañas, memoria de sesión si falla el guardado (`status()`).
- `web/src/toast.js` (5 s, pausa con hover/foco, `role=alert` en error), CSS `.fav` (44x44, `:focus-visible`, animación solo con `prefers-reduced-motion: no-preference`).
- Colocado en: ficha (`render.js` `renderBandCard`), tarjetas de concierto (`render.js` ~l.110), directorio/listas de grupos (`render.js` ~l.328), relacionados (`app.js` l.153), `/favorites`.

## Huecos reales a comprobar y cerrar
1. Resultados de búsqueda: confirmar qué pantalla es «resultados de búsqueda» (filtro por grupo en la agenda y lista de grupos). Si el listado filtrado de la agenda o alguna lista de resultados no usa el botón, añadirlo (`render.js`, `app.js`).
2. Error de cupo: `favorites.add` devuelve `ok:false` al llegar a `MAX_FAVORITES` (200) con almacenamiento sano, y hoy se muestra «no se pudo guardar». Distinguir con un mensaje propio (clave nueva en `web/src/locales/es.json` y `en.json`, p. ej. `favoritesLimit`) en `favorite-button.js`. En modo privado/cuota la acción SÍ se aplica en memoria (ya ocurre); verificar que el toast de error no oculta el «Deshacer».
3. Deshacer cuando falla el guardado: `onAction` ignora el resultado; si falla, mostrar el error igual.
4. Foco tras «Deshacer» y tras repintar: el botón no se recrea (se repinta), así que el foco se conserva. Añadir test. En `/favorites`, al quitar un favorito comprobar que el foco no se pierde (revisar `favorites-view.js`).
5. Revisar claves i18n `favoriteAdd`/`favoriteRemove`/`favoriteAdded`/`favoriteRemoved`/`undo` en es y en, y el contraste del estado error en `styles.css` (solo si falta).

## Pasos (cada uno verificable)
1. Auditar con grep los puntos de render de grupos y conciertos; listar en `notas/` cuáles no llevan botón (resultado del hueco 1).
2. Añadir el botón a los puntos que falten.
3. Implementar los huecos 2 y 3 en `favorite-button.js` + locales.
4. Revisar foco (hueco 4) y ajustar si hace falta.
5. Tests, `npm test` y `python3 -m pytest -q` en verde.

## Tests (vitest, happy-dom, en `tests-js/`)
- `tests-js/favorite-button.test.js` (ampliar): límite de 200 muestra mensaje propio, no el de guardado; «Deshacer» con fallo de guardado muestra error; el foco permanece en el botón tras pulsar y tras deshacer; sincronización entre pestañas (evento `storage` de `window` repinta botones ya montados); etiqueta en inglés tras `setLanguage("en")` + `updateFavoriteButtons()`; la acción se aplica en la sesión cuando el guardado falla (`favorites.has` true y `aria-pressed="true"`).
- `tests-js/band-card.test.js`, `tests-js/app-routes.test.js` o el test de lista correspondiente: existe `button.fav` con `aria-pressed` en ficha, tarjeta de concierto y lista de resultados.
- `tests-js/favorites-design.test.js` ya cubre CSS (44 px, reduced-motion); añadir aserción solo si se toca el CSS.

## Datos de internet
No hacen falta. No interviene el `investigador`.

## Riesgos y dudas
- «Resultados de búsqueda» es ambiguo: puede ser el directorio de grupos o la agenda filtrada por `?band=`. El paso 1 lo resuelve; si no hay pantalla, documentarlo en el ticket.
- El mensaje de límite requiere texto nuevo en es/en: confirmar tono con `docs/favoritos-decisiones.md` (pendiente de validación legal/privacidad).
- No tocar el Worker ni la API (cambio solo de cliente); no usar `innerHTML` con datos.
