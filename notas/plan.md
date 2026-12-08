# Plan BOLO-91: arquitectura CSS moderna

**Objetivo:** ordenar el CSS en 6 capas y usar `light-dark()`, algo de nesting y `@scope`, sin cambiar el aspecto.

Ya hecho (no rehacer): tokens oklch, fuentes, clamp, container queries, foco y tarjeta compacta.

## Pasos
1. `web/src/styles.css`, línea 1: `@layer reset, tokens, base, layout, components, utilities;` seguido del `@import` actual.
2. Repartir SIN reordenar reglas y sin indentar (hay tests con `^selector {` y `\n:focus-visible {`). Hoy: `base` < sin capa. Hay que conservarlo:
   - `reset`: `*{box-sizing}`, `html{text-size-adjust}`, `[hidden]{display:none !important}`.
   - `base`: TODO el resto de los 3 bloques `@layer base` actuales, aunque sean componentes.
   - `layout`: solo `main{container-type}` y `.concerts{container-type}` del bloque Cartel 1/7.
   - `components`: TODO lo que hoy está sin capa (desde «Near me» hasta el final, salvo `/design` y Cartel 1/7, que siguen en `base`).
   - `utilities`: solo `.visually-hidden`.
   - Única excepción sin capa: `@font-face` y el bloque `@view-transition` del principio (comentarlo).
   - Ningún rule de la antigua `base` puede subir a `components`. Los `!important` quedan como están.
3. `scripts/build-tokens.mjs`: un solo `:root` con `color-scheme: light dark`, sin `@media`. Si claro == oscuro, valor literal; si es color, `light-dark(claro, oscuro)`; en sombras (`shadow-sm/md`, solo cambia el color) envolver solo el `oklch()`: `0 1px 3px light-dark(a, b)`. Cualquier otra diferencia (geometría, número de colores): lanzar error. Solo cambian en oscuro colores y esas dos sombras.
4. Adaptar tests: `tests-js/helpers/token-colors.js` (obtener claro/oscuro con `resolveValue`, no partiendo el CSS) y `tokens-build.test.js` (sin `@media`, alias accent/link, test de token cambiado y regex de la primera línea).
5. `@scope (.concert)`: solo `.row-no`, `.date-day`, `.date-month, .date-weekday` (grep antes en `web/src/*.js` de que no se usan fuera de `.concert`). Si se usan fuera, no moverlas. Nada que afecte a la maquetación.
6. Nesting en la fila, solo donde ningún test lea el selector plano (grep en `tests-js/`): candidatos `.band` + `& a`, `.more-actions` + `&:hover, &[aria-expanded="true"]`. No tocar `.provenance a`, `.month-concerts`, `.actions-wrap`. Ojo: no juntar reglas de capas distintas ni cambiar especificidad.
7. `npm run build` y revisar `dist/assets/*.css`: orden de capas intacto; qué hace Vite 8 (lightningcss) con `light-dark()`, nesting y `@scope`. Si transpila `light-dark()` a variables `--lightningcss-*`, es válido (da soporte antiguo): comprobar que `color-scheme` sigue en `:root` y anotarlo en la doc. No cambiar `cssTarget`.
8. Nuevo `tests-js/css-architecture.test.js` (ver abajo).
9. `docs/css-arquitectura.md` (corto: capas, qué va en cada una, por qué la antigua base se queda en `base`, `light-dark`, soporte) y una línea en `CLAUDE.md`.

## Tests que lo demuestran
- La primera línea declara las 6 capas en ese orden.
- Quitando comentarios, todo bloque de primer nivel de `styles.css` es `@layer`, `@import`, `@font-face` o el media de view transitions.
- `[hidden]` está en `reset`; el CSS generado está en `@layer tokens`, usa `light-dark(` y no tiene `prefers-color-scheme`.
- gzip (`node:zlib`) de `styles.css` + tokens generados < 15 * 1024 bytes.
- `npm run check` en verde; `npm run test:e2e` (axe color-contrast, claro y oscuro) si se puede ejecutar; si no, decirlo.

Aceptación «tarjeta móvil -50 %»: ya cumplida por BOLO-67/108 (~462 -> ~197 px); solo citarlo.

## Datos de internet
No hacen falta.

## Riesgos y dudas
- Cambios de cascada invisibles para happy-dom y los tests de texto: revisar el diff línea a línea; falta verificación visual en navegador real (claro y oscuro).
- `@scope` no se transpila: en navegadores antiguos (Firefox < 146) se perdería la tipografía de la fecha; degradación solo estética. Con empate de especificidad, la proximidad de scope gana al orden.
- Si el gzip supera 15 KB, no minificar a mano: informar.
