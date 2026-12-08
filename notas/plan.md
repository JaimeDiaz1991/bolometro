# Plan BOLO-112: Cartel 7/7, accesibilidad, rendimiento y QA final

**Objetivo:** cerrar el rediseño con foco visible coherente, avisos sin ruido, fuentes precargadas y documentación honesta de lo pendiente.

No hace falta investigador. Reglas: nada inline (CSP) y ningún literal nuevo de color o tamaño (usar tokens).

## Pasos
1. Foco (`tokens/*.tokens.json`, `web/src/styles.css` línea 49): `--focus-width` (3px) y `--focus-offset` (3px) como tokens;
   `:focus-visible { outline: var(--focus-width) solid var(--red); outline-offset: var(--focus-offset) }`.
2. En `styles.css`: borrar las reglas de foco repetidas (~162, 236, 326, 349); conservar las de offset negativo y `.highlight`.
   `outline-color: var(--paper)` en descendientes de contenedores en tinta: `.build-info` (ya), `div.empty`, `.featured-date`.
   Después `node scripts/update-tokens-baseline.mjs` (el baseline solo puede encoger).
3. Movimiento (`styles.css`): `rotate` de `.stamp` y `.featured-stamp` dentro de `prefers-reduced-motion: no-preference`.
   Comprobar que no queda `animation`/`transition` fuera de ese media (microinteracciones ya cubiertas).
4. Encabezados: la estructura ya parece correcta (`index.html` h1; `render.js` h2 destacado y meses, h3 conciertos). Fijarla con test;
   corregir solo si el test falla (revisar `h2.list-heading` y que la fila del destacado no salte niveles).
5. Avisos: filtros y fechas ya pasan por `announceCount` (`render.js` 513, `filter-bar.js`). Quitar `aria-live` de `#listing`
   (`web/index.html`; hoy relee la lista entera) y asegurar que carga, error y aviso de datos antiguos sigan anunciándose en un
   `role="status"` que persista en el DOM (reutilizar `announcer()`); actualizar el comentario de `render.js` ~545.
6. «Ver más»: no existe paginación ni ese botón en el front. No crearlo; dejarlo anotado en el ticket como no aplicable.
7. Preload (`web/index.html`): tres `<link rel="preload" as="font" type="font/woff2" crossorigin>` para
   `/fonts/anton-latin-400-normal.woff2`, `archivo-latin-400-normal.woff2` y `archivo-latin-800-normal.woff2`. Ni 500 ni 700.
8. Grano: es solo `background-image` del `body` (no reserva caja, no mueve el diseño). Sin cambios; fijarlo con test.
9. Mejoras progresivas: verificar la alternativa de `closedby` (clic en el fondo, `native-ui.js`), anchor, `animation-timeline` y
   `base-select` (bajo `@supports`). `::scroll-button` no se implementa: queda el desplazamiento nativo (comprobar que los chips son alcanzables).
10. Docs: `web/src/locales/{es,en}.json` (`a11yChecked*`, `a11yLimit*`, fecha en `accessibility-view.js` si está fija), sin afirmar
    pruebas no hechas; `web/src/design-view.js` (+ locales): nota sobre foco, movimiento reducido y alternativas;
    `docs/accesibilidad-revision-manual.md`: filas Safari/Firefox y «Pendiente manual»; `CLAUDE.md`: una línea.

## Tests
- Nuevo `tests-js/cartel-a11y.test.js`:
  - CSS: regla global de foco con tokens, variante papel en los tres contenedores, `rotate` solo en `no-preference`, grano solo como fondo.
  - `index.html`: exactamente esos 3 preload con `crossorigin`; un h1; `#listing` sin `aria-live`.
  - DOM: destacado y meses h2, conciertos h3; cambiar filtro y rango de fechas escribe en `#filter-announcer`; carga y error se anuncian.
- Ajustar los que dependan de lo cambiado (`render.test.js` ~395, `theme-contrast.test.js` si mira `--focus`).
- `npm run check` y `python3 -m pytest -q`.
- `npm run test:e2e` (axe, specs existentes) si hay navegadores; si no, anotarlo como no ejecutado.

## Pendiente manual (no inventar resultados)
Capturas, dispositivos reales, VoiceOver/NVDA, Safari/Firefox, contraste visual en oscuro, INP/CLS/LCP.

## Riesgos y dudas
- El job `a11y` del CI bloquea `deploy` y hay specs «sin ejecutar»: intentar e2e en local; no añadir specs que no se hayan ejecutado.
- Rojo como foco: comprobar contraste 3:1 sobre papel (claro y oscuro) y tintas de estilo; si falla, informar en vez de cambiar la paleta.
- Quitar `aria-live` de `#listing` puede silenciar otras vistas que pintan ahí (favoritos, fichas): revisarlo; el foco al h1 ya cubre la navegación.
