# Plan BOLO-93: UI con HTML nativo (popover, invoker commands, anchor positioning, dialog)

## Objetivo
Sustituir el JS propio de apertura/cierre/foco/Esc del menú «⋯», Compartir, aviso de analítica y toasts por `[popover]`, `popovertarget`/`command` y `<dialog>`, con fallback sin anchor positioning y sin romper los tests actuales.

## Estado actual (leído)
- `web/src/actions-menu.js`: `div.actions-wrap > button.more-actions[aria-expanded][aria-controls] + ul.actions-menu[hidden]`; listeners globales click/Escape/focusout.
- `web/src/render.js` (`shareButton`, l.57-76; `sharer`, l.45; `concertItem`, l.197): comparte con `shareConcert` (`web/src/share.js`) y avisa por `status` (live region de la lista).
- `web/src/toast.js`: `#toast` (`role=status`, `hidden`, timer propio con pausa).
- `web/src/consent-banner.js`: `#consent` (index.html l.61), `section.consent-banner` fixed, `ResizeObserver` + `--consent-h`, keydown Escape global, `body.consent-open`.
- CSS en `web/src/styles.css` (l.281-350): `.toast`, `.consent-banner`, `body.consent-open`, `.actions-wrap/.actions-menu`.

## Pasos
1. **Utilidad `web/src/native-ui.js`** (nueva): `supportsPopover()` (`HTMLElement.prototype.hasOwnProperty("popover")`), `supportsInvokers()` (`"commandForElement" in HTMLButtonElement.prototype`), `showPopover/hidePopover` seguros (no-op si no hay soporte, usa atributo `data-open` como degradación). Verificable: test unitario.
2. **Menú «⋯»** (`web/src/actions-menu.js`, `render.js`):
   - Panel `ul.actions-menu[popover=auto][id]`; botón `popovertarget=id` (sin listener de clic) con `aria-expanded` sincronizado por un solo listener `toggle` en el panel (los eventos `toggle` no burbujean: se añade en cada panel, no global). Mantener `aria-controls`, `aria-label`, sin `role="menu"`.
   - Eliminar listeners globales click/keydown/focusout y `setOpen`. Esc, clic fuera y exclusión mutua los da `popover=auto`; el foco vuelve al botón nativamente.
   - Cerrar al elegir opción: `popover` sigue abierto tras clic en enlace/botón, así que un único listener `click` en el panel llama `hidePopover()` (para Compartir, el diálogo lo abre y el menú se cierra).
   - CSS: `.more-actions { anchor-name: --a-<id> }` por estilo inline `style="anchor-name:--m-N"` (o `anchor-scope`/`anchor-name` + `position-anchor` con id único generado desde `anchor`; `setAttribute("style")` es válido, no es innerHTML). `.actions-menu { position-anchor; position-area: bottom span-right; position-try-fallbacks: flip-block, flip-inline; margin:0; inset:auto }` dentro de `@supports (position-anchor: --x)`.
   - Fallback sin anchor positioning: `.actions-wrap{position:relative}` y `.actions-menu{position:absolute; top:100%; left:0}` (estático debajo del botón), con `popover` seguiendo en top layer: usar `position:fixed` solo en el bloque `@supports`. Sin soporte de `popover` (navegadores viejos): `[popover]:not(:popover-open)` no aplica; degradar mostrando con `data-open` + `hidden` (rama en `native-ui.js`).
3. **Compartir** (`render.js` `shareButton`, `share.js`, nuevo `web/src/share-dialog.js`):
   - Si `navigator.share` existe (y `canShare`): se mantiene el flujo actual (`shareConcert`).
   - Si no: un `<dialog id="share-dialog">` único (creado al vuelo en `document.body`, textos i18n) con input readonly de la URL, botón «Copiar enlace» (clipboard, ya hay `shareConcert` con fallback) y «Cerrar» (`<button command="close" commandfor="share-dialog">`). Abrir: el botón Compartir lleva `command="show-modal" commandfor="share-dialog"` cuando no hay `navigator.share`; la URL del concierto se rellena en un listener `command`/`click` previo (antes de abrir) – con polyfill del invoker: `click` → `dialog.showModal()` si no hay `commandForElement`.
   - Esc y foco de vuelta: nativos de `showModal`; devolver foco explícito al botón «⋯» o al botón Compartir si el nativo lo deja en el panel cerrado (comprobar en test).
   - Mensaje «Enlace copiado» sigue por el `status` de la lista (o toast).
   - Locales: añadir `shareDialogTitle`, `copyLink`, `close` en `web/src/locales/{es,en}.json` (reutilizar `linkCopied`, `shareFailed` existentes).
4. **Aviso de analítica** (`consent-banner.js`, `web/index.html` l.61, CSS):
   - `#consent` pasa a `<section id="consent" popover="manual" aria-label=...>`; abrir/cerrar con `showPopover()/hidePopover()` en lugar de `data-open`/`replaceChildren` condicional; no modal, sin trampa de foco, no tapa contenido (mantener `--consent-h` y `body.consent-open` para el padding; si se sustituye por `:has(#consent:popover-open)` quitar `ResizeObserver` y `observer`).
   - Mantener botones y foco: Esc se cierra con un único `keydown` dentro del propio popover (manual no cierra con Esc nativo) -> `dismiss`; eliminar el listener global `document keydown` y `escape`.
   - Mantener `trigger.focus()` al cerrar, `snooze`, `getConsent`.
5. **Toasts** (`toast.js`, CSS): `#toast` con `popover="manual"` dentro de un wrapper/live region `div#toast-region[role=status][aria-live=polite][aria-atomic]` permanente (no `hidden`); contenido se cambia y `showPopover()`; para errores `role=alert` en la región. `hideToast` → `hidePopover()`. Mantener temporizador y pausa (comportamiento, no apertura). Coordinar con el aviso: ambos en top layer, toast se coloca encima del aviso con `bottom: calc(var(--consent-h)…)` (se mantiene la regla actual).
6. **CSS** `web/src/styles.css`: `[popover]` resetea UA (`border`, `inset`, `margin`, `padding`, `overflow`); reglas `:popover-open`; `.toast[hidden]` y `body.consent-open .toast` se adaptan; `@starting-style` solo con `prefers-reduced-motion: no-preference`. Quitar `.concert-actions:has(.actions-menu:not([hidden]))` y `[hidden]` del menú.
7. **Tests** (ver abajo) y **documentación**: actualizar líneas de BOLO-67/70 en `CLAUDE.md` y `docs/analitica-favoritos.md`; `docs/accesibilidad-revision-manual.md` (Esc/foco).

## Tests
- Polyfill mínimo `tests-js/helpers/popover-polyfill.js` (solo si happy-dom no lo trae): `popover` attr, `showPopover/hidePopover/togglePopover`, `matches(":popover-open")` vía atributo `data-popover-open`, evento `toggle` con `newState`, Esc → `hidePopover` en `popover=auto`, cierre al hacer clic fuera, `dialog.showModal/close` y `commandfor/command` (`show-modal`, `close`, `request-close`) emulados con listener de click. Se importa en los tests afectados, no en un setup global.
- Reescribir `tests-js/actions-menu.test.js` para el nuevo contrato (`popover` attr, `popovertarget`, `aria-expanded` vía `toggle`, Esc cierra y foco al botón, exclusión mutua, cerrar al elegir).
- Adaptar `tests-js/toast.test.js`, `tests-js/consent.test.js`, `tests-js/share-render.test.js`, `tests-js/share.test.js` y los de favoritos (`favorites-e2e/edge/a11y.test.js`, helper `tests-js/helpers/favorites-e2e.js`) a `popover`/`dialog`; axe-core debe seguir en verde (nombres accesibles, `aria-controls`).
- Nuevo `tests-js/share-dialog.test.js`: sin `navigator.share` abre el diálogo con la URL, «Copiar enlace» copia y anuncia, `Cerrar` y Esc devuelven foco; con `navigator.share` no hay diálogo.
- Nuevo test de degradación: sin soporte de popover/invoker (polyfill ausente) el menú sigue abriéndose con `data-open` y los enlaces son operables.
- Playwright en `e2e/` (no entra en `npm test`): añadir caso con teclado (Tab, Enter, Esc, foco vuelve) en Chromium; ejecutar `npm run test:e2e` si es viable.
- Comandos: `npm test`, `python3 -m pytest -q`, `npm run build`.

## Datos externos
No hacen falta; el `investigador` no interviene (la compatibilidad se comprueba con MDN/caniuse por el programador si hace falta).

## Riesgos y dudas
- "Funciona sin el bundle de islas": la agenda se pinta por JS (`render.js`), así que se interpreta como que el menú/diálogo/aviso no dependen de listeners propios para abrir/cerrar (`popovertarget`, `command`); `command="show-modal"` carga la URL: sin JS no puede rellenarse. Aceptar: el `<dialog>` de compartir se crea con el render y la URL va ya puesta en el input por concierto (un `<dialog>` por tarjeta, id `${anchor}-compartir`), evitando listener previo. Decidir en implementación (más DOM, pero 100% declarativo).
- `popover=auto` y exclusión mutua: abrir el diálogo desde dentro del menú cierra el menú; el foco al cerrar el diálogo debe volver al botón «⋯» (probar; si no, guardar `previouslyFocused`).
- Anchor positioning (Chrome 125+, Safari 26, Firefox 147+): usar `@supports`, probar vuelco con `position-try-fallbacks` en 375 px.
- Invoker Commands (Chrome 135+, Firefox 144+, Safari reciente): fallback con click listener solo cuando `!supportsInvokers()` (el único JS aceptado).
- happy-dom puede no soportar `popover`/`:popover-open`/`dialog.showModal`: hay polyfill de test; si el polyfill se desvía del comportamiento real, cubrir lo crítico en Playwright.
- El toast en top layer y el aviso (ambos `manual`) se apilan por orden de apertura: verificar que el toast queda encima.
- Los textos del ticket y el CSP: no se usan `<script>` inline ni `innerHTML`; `style` inline para `anchor-name` es atributo (CSP actual a revisar en `worker/` por `style-src`; si bloquea, usar clases/`attr()` no soportado → alternativa: `anchor-name` con `:nth-child` no viable; usar `anchor-scope: all` + `anchor-name: --menu` común en cada `.actions-wrap`, que evita estilos inline).
