# Arquitectura CSS (BOLO-91)

Todo el CSS vive en `web/src/styles.css` (un solo archivo, sin preprocesador). Tamaño: 6,2 KB gzip del fuente sin minificar (`web/src/styles.css`, el que mide
`tests-js/css-architecture.test.js` con límite de 15 KB) y 4,3 KB gzip del CSS construido por `npm run build` (`dist/assets/*.css`, minificado).

## Capas

La primera línea declara el orden: `@layer reset, tokens, base, layout, components, utilities;`

- `reset`: `box-sizing`, `text-size-adjust`, `prefers-reduced-motion: reduce`.
- `tokens`: variables en `:root`.
- `base`: `body`, `h1`, enlaces y un único `:focus-visible` global (con variante `forced-colors`).
- `layout`: cabecera, filtros, listas contenedoras de tarjetas, rejillas.
- `components`: tarjeta, botones, calendario, buscador, favoritos, toast, aviso de consentimiento, movimiento.
- `utilities`: `[hidden]` y `.search-status`.

Fuera de capas solo queda el `@media` con `@view-transition`. `[hidden] { display: none !important }` está en la última capa:
entre declaraciones `!important` gana la capa anterior, por eso la tarjeta ancha puede forzar `.actions-menu { display: flex !important }`.

## Tokens y color

Los colores base son pares `light-dark(#claro, #oscuro)` en hex opaco con `color-scheme: light dark`; no hay `@media (prefers-color-scheme)`.
Los tests (`tests-js/helpers/css-tokens.js`, `tests/test_project.py`) leen esos pares y comprueban el contraste AA exacto.
Los tonos derivados no críticos (`--accent-soft`, `--border-soft`) usan `color-mix(in oklch, ...)` ; `--accent-soft` se verifica aparte en `theme-contrast.test.js` (`mixOklch`, acento sobre la mezcla >= 4,5 en claro y oscuro; claro: ~4,65).
`light-dark()` es Baseline 2024: en navegadores anteriores el color cae al valor por defecto del navegador.

## Nesting y `@scope`

Se usa nesting nativo (`&`, selectores anidados) donde evita repetir un bloque. `@scope` se aplica solo a `.history` y `.metrics-cards`
(bloques autocontenidos y sin dependencia visual crítica; Chrome 118, Safari 17.4, Firefox 146). Se usa `:scope > div` porque el minificador
(lightningcss) no admite el selector relativo `> div` dentro de `@scope`.

## Tarjeta con container queries

`.concerts` y `.month-concerts` son contenedores (`container: card / inline-size`); `.concert` es hijo suyo, así que puede consultarlos.
Por defecto la tarjeta es compacta (acción primaria + «⋯»). Con `@container card (min-width: 34rem)` oculta «⋯» y muestra las acciones en línea.
Sustituye al `@media (max-width: 639px)` de BOLO-67. En modo ancho el botón «⋯» queda con `display: none` (fuera del árbol de accesibilidad) aunque conserve `aria-expanded="false"` y `aria-controls` en el DOM; el menú se muestra siempre en línea. `actions-menu.js` no cambia (no usa `matchMedia`).
Los tamaños (fecha, huecos, relleno) usan `clamp()` con unidades `cqi`.

## Tipografía

Se mantiene la pila del sistema (`system-ui`, `ui-rounded`): no se autoalojan fuentes porque no hay descarga verificable (checksum y licencia)
y el coste en rendimiento no está justificado. Los tamaños son fluidos con `clamp()` y `rem` en el mínimo (el zoom de texto sigue funcionando, WCAG 1.4.4).
Si se añade una fuente: `@font-face` local en `/fonts/`, `font-display: swap` y `<link rel="preload">`; los tests ya solo permiten `url(/fonts/...)`.

## Medidas

La altura media de la tarjeta a 375 px es ~242 px (igual que antes del cambio: ahora incluye la línea de fuente de BOLO-78).
