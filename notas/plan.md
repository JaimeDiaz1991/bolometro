# Plan BOLO-101: microinteracciones solo CSS

Objetivo: añadir animaciones CSS (sticky de mes, aparición de tarjetas, entrada de popovers/dialogs, feedback del corazón) sin JS nuevo, sin inline (CSP) y sin cambios de INP/CLS.

## Hallazgos en el código
- Solo se toca `web/src/styles.css` (más un test nuevo). Ya existe `@media (prefers-reduced-motion: reduce) { * { animation: none; transition: none; } }` (~l.256); se conserva como red de seguridad.
- `.month-heading` (l.409): `position: sticky; top: 0`, dentro de `li.month-group` (render.js l.294). `.concert` es el `li` de tarjeta (l.67), con `transition` y `.highlight` (animation `highlight-pulse`).
- Corazón: `button.fav`, `.fav-on`, `.fav-pop`. `favorite-button.js` ya añade `fav-pop` al marcar y lo quita en `animationend`; el `@keyframes fav-pop` ya existe (scale 1.2, l.303-307). Falta solo mejorarlo (no hace falta JS).
- Popovers: `.actions-menu[popover]` (l.388, oculto con `:not(:popover-open){display:none}`), `.toast[popover]` (l.346-354, `transform: translateX(-50%)`, hay que conservarlo), `.consent-banner[popover]` (l.358-359), dialog `.share-dialog` (l.398).

## Pasos (todo en `web/src/styles.css`, en un bloque nuevo al final "Microinteracciones (BOLO-101)")
1. Cabecera de mes: dentro de `@media (prefers-reduced-motion: no-preference)` y `@supports (animation-timeline: scroll())`, declarar un `@keyframes month-stuck` (de `box-shadow: none` a `0 2px 4px rgba(0,0,0,.12)`, solo box-shadow/border-color, sin layout) y aplicar `.month-heading { animation: month-stuck linear both; animation-timeline: scroll(nearest block); animation-range: 0 2rem; }`. Alternativa si se nota raro: `view()` con `animation-range`. No cambiar `position`, `padding` ni altura (CLS).
2. Aparición de tarjetas: `@media (no-preference)` + `@supports (animation-timeline: view())`: `.concert:not(.skeleton) { animation: concert-in linear both; animation-timeline: view(); animation-range: entry 0% entry 30%; }` con `@keyframes concert-in { from { opacity: 0; translate: 0 8px; } }`. Usar `translate` (no `transform`) para no pisar `fav-pop`/hover. Excluir `.concert.highlight` (conserva su animación) y no animar `.skeleton`.
3. Popovers y dialogs (solo `@media (no-preference)`; `@starting-style` solo aquí):
   - `.actions-menu[popover]:popover-open`, `.toast[popover]:popover-open`, `.consent-banner[popover]:popover-open`, `.share-dialog[open]`: estado abierto con `opacity: 1`.
   - Base (en el mismo bloque): `transition: opacity .15s, translate .15s, display .15s allow-discrete, overlay .15s allow-discrete;` con `transition-behavior: allow-discrete`; estado cerrado `opacity: 0; translate: 0 4px` (no `transform`, el toast ya usa `translateX(-50%)`).
   - `@starting-style { .actions-menu[popover]:popover-open, .toast[popover]:popover-open, .consent-banner[popover]:popover-open, .share-dialog[open] { opacity: 0; translate: 0 4px; } }`.
   - `.share-dialog::backdrop`: transición de `background-color` con `@starting-style` equivalente.
   - Mantener las reglas `:not(:popover-open){display:none}`; con `display` en la transición (allow-discrete) la salida también anima. Quitar la `.toast { transition: opacity 0.2s }` de l.306 o fusionarla para no duplicar.
4. Corazón: en el bloque ya existente `no-preference` (l.303) ajustar `fav-pop` (keyframes 0/40/100% con `scale` y un ligero cambio de color) y añadir `.fav-on { transition: color .15s, background-color .15s }`. Sin tocar `favorite-button.js`.
5. Documentar en `CLAUDE.md` una línea "Microinteracciones (BOLO-101)" con las guardas y la limitación (sin verificar en navegador real).

## Tests (vitest, nuevo `tests-js/microinteractions-css.test.js`, leyendo `web/src/styles.css` como `native-ui-css.test.js`)
- Helper que extrae el bloque de cada `@media`/`@supports` por conteo de llaves.
- `animation-timeline` solo aparece dentro de `@media (prefers-reduced-motion: no-preference)` y de `@supports (animation-timeline: ...)` (ninguna aparición fuera).
- `@starting-style` y `allow-discrete` solo dentro de `@media (prefers-reduced-motion: no-preference)`.
- Existen los selectores: `.month-heading`, `.concert` con `view()`, `.actions-menu[popover]`, `.toast[popover]`, `.consent-banner[popover]`, `.share-dialog`, `.fav-pop`.
- Las animaciones de `view()` solo usan `opacity`/`translate` (regex sobre el `@keyframes concert-in`); el de mes solo `box-shadow`/`border-color` (sin `height`, `padding`, `margin`, `top`).
- Sigue existiendo la regla `reduce` con `animation: none`.
- Sin `style=` ni `<script>` nuevos (ya cubierto por `no-unsafe-dom.test.js`; correr entero).
- Verificación final: `npm run check` (lint, tipos, tests, build) y `python3 -m pytest -q`.

## Datos reales
No hacen falta; no interviene el investigador.

## Riesgos
- `animation-timeline: view()` en `.concert` dentro de `li.month-group` sticky: probar que no afecta al scroll anclado ni a `scroll-margin-top`; usar `translate` para evitar crear contexto de apilamiento problemático (opacity ya lo crea: comprobar que el menú ⋯ en `popover` (top layer) no queda recortado; sí está en top layer, así que sin riesgo).
- Tarjetas fuera de pantalla al cargar con `opacity:0` hasta entrar en el rango: con `entry 0% entry 30%` las del primer viewport aparecen parcialmente; si molesta, usar `entry 0% cover 15%`. Imprimir/lectores no se ven afectados.
- `overlay`/`allow-discrete` solo en Chrome 117+/Safari 17.4+; sin soporte, se ignora y degrada a aparición instantánea.
- Sin verificar en navegador real (pendiente `npm run test:e2e`); CLS/INP no se miden en tests unitarios, se garantiza por diseño (solo opacity/translate/box-shadow, sin cambios de caja).
