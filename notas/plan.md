# Plan BOLO-68: quitar contenido duplicado (estilos en el pie y contador de favoritos)

## Objetivo
Que cada pantalla muestre una sola vez la lista de estilos y un único contador de favoritos.

## Hallazgos
- Estilos duplicados: `paintExtras` en `web/src/app.js` (línea ~196) añade en la portada y en las páginas de grupo `section(t("stylesHeading"), styles.map(styleLink))` con los 16 estilos, también los de 0 conciertos. Ya existe el filtro de estilos (`render.js`, con contador «Punk (3)» y «Metal (0)» deshabilitado, BOLO-61).
- Contador duplicado: `web/src/main.js` pinta `#fav-count` en la cabecera (`web/index.html:48`) y `web/src/favorites-view.js:59` pinta además `p.count` («N favoritos») bajo «Tus grupos».

## Decisión (la más simple)
- Estilos: ELIMINAR el bloque del pie en portada y grupo. La alternativa (filtrar por conciertos con contador) exigiría pedir `/api/styles` con `concerts` en esas rutas y duplicaría igualmente el filtro. El descubrimiento de estilos sigue en el filtro de la agenda, en los enlaces `.band-styles` de cada grupo y en las páginas de estilo (padre/subestilos). Cumple «o eliminar el bloque».
- Favoritos: ELIMINAR el `p.count` de «Tus grupos» y conservar el de la cabecera, que es global (aparece en todas las pantallas y ya es el único texto contador junto al nav).
  Para no perder el aviso accesible, `#fav-count` pasa a ser `aria-live="polite"` en `index.html` (verificar que no lo tenga ya).

## Pasos
1. `web/src/app.js`: borrar la línea `section(t("stylesHeading"), styles.map(styleLink)),` de la rama no-estilo de `paintExtras`. `styleLink` se sigue usando en la rama de estilo. Si `section` y `styles` quedaran sin uso en esa rama, no tocar lo demás.
2. `web/src/locales/{es,en}.json`: quitar la clave `stylesHeading` si ya no se usa (grep antes).
3. `web/src/favorites-view.js`: quitar el `el("p", { className: "count", ... })` (línea 59).
4. `web/index.html`: `aria-live="polite"` en `#fav-count` si falta.
5. Actualizar tests y docs que mencionen el bloque (grep «Estilos»/`stylesHeading` en `docs/`, `CLAUDE.md` no hace falta).

## Tests (vitest, `npm test`)
- `tests-js/app-routes.test.js` (o nuevo `tests-js/no-duplicates.test.js`): en la portada y en `/bands/:slug`, `extras` NO contiene enlaces `a[href^="/styles/"]` fuera de `.band-styles`, ni el encabezado «Estilos»; en la página de estilo siguen apareciendo padre y subestilos.
- `tests-js/favorites-e2e.test.js:171` y `favorites-a11y.test.js:63` usan `.favorite-bands .count`: reescribir para comprobar que no existe `.favorite-bands .count` y que el contador de la cabecera (`#fav-count`, montado en el test si hace falta) muestra «2 favoritos»; en toda la vista `/favorites` el texto «favorito(s)» como contador aparece una sola vez.
- Ejecutar `npm run check` y `python3 -m pytest -q` (sin cambios esperados en Python/Worker).

## Datos de internet
No hacen falta.

## Riesgos
- Se pierde un enlace de rastreo SEO a todas las páginas de estilo desde la portada. Mitigación: siguen en el `sitemap.xml` y enlazadas desde los grupos y entre estilos; avisar al revisor.
- Otros tests (e2e Playwright, `e2e/`) podrían buscar el bloque «Estilos»: grep antes de cerrar.
- Si el contador de favoritos en cabecera está oculto en móvil por CSS, comprobar `styles.css` para que siga visible en `/favorites`.
