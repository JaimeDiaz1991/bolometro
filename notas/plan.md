# Plan BOLO-13: estado de carga con esqueleto y mejores errores

## Objetivo
Sustituir «Cargando conciertos…» y el error genérico por un esqueleto con la forma de la lista, errores distintos para sin conexión y fallo de servidor, reintento que devuelve el foco y conservación de los últimos datos si una recarga falla.

## Hallazgos
- No existe `mensajes.js`: los textos viven en `web/src/locales/{es,en}.json` (i18next, `t()` de `web/src/i18n.js`). Se añaden ahí las claves nuevas.
- `web/src/render.js` tiene `renderLoading` (un `<p class="status">`) y `renderError(container, onRetry)`. `web/src/app.js` `loadAndRender` pone `aria-busy`, guarda el repintado en `redraws` y, en el reintento, enfoca el contenedor `#listing` (tabindex -1). `web/src/api.js` lanza `Error` genérico en `!res.ok`.
- Tests actuales que hay que mantener o adaptar: `tests-js/render.test.js` (bloques «loading and error states» y `loadAndRender`), `tests-js/language-switcher.test.js` (~l.110, error + retry), `tests-js/i18n.test.js` (l.69-70 usa `loading`/`retry`), `tests-js/api.test.js`.
- Nota: `loadAndRender` no se vuelve a llamar salvo en el reintento, así que «recarga» = reintento (y, si se añade, evento `online`).

## Pasos
1. `api.js`: errores tipados. `FetchError`/propiedad `kind`: `"offline"` si `fetch` lanza `TypeError` o `navigator.onLine === false`; `"server"` si `!res.ok` o JSON inválido (guarda `status`). Verificable en `api.test.js`.
2. Locales es/en: añadir `loadingLabel` (texto accesible del esqueleto, p. ej. «Cargando conciertos…»; se conserva `loading`), `errorOffline` («Sin conexión. Comprueba tu red e inténtalo de nuevo.»), `errorServer` («El servidor no responde correctamente. Inténtalo de nuevo en unos minutos.»), `errorStale` (aviso «No se pudo actualizar; se muestran los últimos datos.»). Mantener `error` como fallback. Mismas claves en ambos idiomas (lo comprueba i18n.test).
3. `render.js` `renderLoading`: esqueleto con 3 `<li class="concert skeleton" aria-hidden="true">` dentro de `<ul class="concerts">` con bloque de fecha y 2 líneas de texto, más un `<p class="status">` con `loading` (visible para lectores de pantalla, `role="status"`). Sin `innerHTML`.
4. `render.js` `renderError(container, onRetry, kind)`: elige `errorOffline`/`errorServer`/`error` según `kind`; contenedor `role="alert"` con mensaje y botón `.retry`. Añadir `renderStaleNotice` (aviso `.status.error` con botón de reintento) que se antepone al listado cuando hay datos previos.
5. `app.js`: recordar el último `data` correcto por contenedor (WeakMap). Si el reintento falla y hay datos previos: repintar el listado con el aviso `errorStale` y botón Reintentar (no sustituir por error a pantalla completa). Si no hay datos previos: `renderError` con el `kind`. Durante la recarga con datos previos, mantener el listado y marcar solo `aria-busy="true"` (sin esqueleto). `aria-busy` pasa a `"false"` siempre en `finally`. Foco: tras el reintento, el foco va al contenedor (ya existente) en éxito y en fallo; revisar que el botón nuevo no deje el foco en `body`.
6. `styles.css`: `.skeleton` con bloques grises usando tokens (`--border`/`--surface`), animación de pulso solo bajo `@media (prefers-reduced-motion: no-preference)`; claro y oscuro. Si se tocan colores, respetar `tests-js/theme-contrast.test.js`.
7. `web/index.html`: sin cambios previstos (`aria-busy="true"` inicial ya correcto).
8. Cambio de idioma: `redraws` debe repintar esqueleto/error/aviso con el idioma activo.

## Tests (vitest, happy-dom)
- `api.test.js`: `fetch` rechazado -> kind offline; 500/503 -> kind server; JSON sin `concerts` -> server.
- `render.test.js`, tres estados:
  - Carga: esqueleto presente (>=3 `.skeleton`, `aria-hidden`), texto accesible, `aria-busy="true"` durante y `"false"` después, sin esqueleto al terminar.
  - Error sin conexión y error de servidor: mensajes distintos (es y en), botón Reintentar, `role="alert"`.
  - Recarga fallida con datos previos: sigue habiendo `li.concert` + aviso `errorStale`; reintento correcto quita el aviso.
  - Reintento devuelve el foco al contenedor (éxito y fallo) y no a `body`.
- `language-switcher.test.js`: cambiar idioma en estado error offline repinta el mensaje traducido.
- Adaptar los tests existentes que dependan de `es.error` genérico. Comprobar `english-code.test.js` (código en inglés) y `i18n.test.js` (paridad de claves).
- Ejecutar `npm test` y `npm run build`.

## Datos
No hacen falta datos de internet ni intervención del `investigador`.

## Riesgos y dudas
- `navigator.onLine` es poco fiable: priorizar el `TypeError` de `fetch`; usar `onLine` solo como apoyo. En happy-dom hay que simularlo.
- El esqueleto no debe leerse como contenido: `aria-hidden` en el esqueleto y un único texto de estado accesible, para evitar doble anuncio con `aria-live="polite"` del contenedor.
- «Recarga» hoy solo ocurre en el reintento; no se añade sondeo periódico. Reintento automático al evento `online` queda como opcional (fuera de alcance salvo que el programador lo vea trivial).
- Evitar listeners duplicados (`popstate`/`hashchange` ya se añaden en cada carga; no empeorar).
