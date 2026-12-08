# Arquitectura CSS (BOLO-91)

`web/src/styles.css` declara en su primera línea el orden de las capas (de menor a mayor prioridad):
`@layer reset, tokens, base, layout, components, utilities;`

| Capa | Contenido |
| --- | --- |
| `reset` | `box-sizing`, `text-size-adjust` y `[hidden]` |
| `tokens` | `web/src/tokens.generated.css` (generado, no editar) |
| `base` | elementos y los estilos que ya estaban en la antigua capa `base` |
| `layout` | contenedores de las container queries (`main`, `.concerts`) |
| `components` | todo lo que antes no tenía capa; las reglas nuevas de componentes van aquí |
| `utilities` | `.visually-hidden` |

Sin capa solo quedan `@font-face` y el bloque de View Transitions.

La antigua `base` incluye muchos componentes y **se queda en `base`**: antes perdía frente a las reglas sin capa
(ahora `components`) con independencia de la especificidad. Subir una regla a `components` puede cambiar la cascada.
Con `!important` el orden de capas se invierte (gana `reset`).

## Tema claro y oscuro

`scripts/build-tokens.mjs` emite un solo `:root` con `color-scheme: light dark` y `light-dark(claro, oscuro)`.
`light-dark()` solo admite colores: en las sombras se envuelve el color, y el generador falla si el modo oscuro
cambia otra cosa. El build de Vite (lightningcss) lo transpila a variables `--lightningcss-light/dark` conmutadas
por `prefers-color-scheme`, así que funciona en navegadores sin `light-dark()`. Las variables se resuelven en `:root`:
cambiar `color-scheme` en un elemento interior no cambia sus colores en el build.

## Nesting, `@scope` y soporte

El nesting nativo se aplana en el build. `@scope` no se usa (decisión de BOLO-91): no se transpila y los
navegadores sin soporte (Firefox < 146) descartan el bloque entero, así que se perdería la tipografía de la fecha.
Se mantienen selectores planos.

`tests-js/css-architecture.test.js` vigila las capas y un presupuesto de 15 KB gzip (`styles.css` + tokens).
Falta la verificación visual en navegador real (claro y oscuro).
