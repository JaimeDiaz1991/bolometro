# Plan BOLO-12: tema visual propio, modo oscuro cuidado y tipografía

## Objetivo
Dar identidad a Bolómetro con variables CSS de diseño, paletas clara y oscura con contraste AA verificado por test, cabecera con 🎸, tarjetas con sombra suave y estados hover/focus visibles, sin dependencias nuevas.

## Estado actual
- Todo el CSS está en `web/src/styles.css` (importado desde `web/src/main.js`). Solo existe `--accent` (#c2410c claro, #fb923c oscuro). El fondo oscuro está fijado en `body` (#121212/#f2f2f2) dentro de `@media (prefers-color-scheme: dark)`; en claro depende del navegador.
- Colores literales repetidos: `#fff`, `#121212` (texto del badge y de `.selected`), `rgba(128,128,128,...)` (bordes, fondo de `.concert.next` y `.highlight`), `opacity` en `.brand`, `.build-info`, `.outside`.
- `web/index.html`: `<h1><span class="brand">Bolómetro</span><span data-i18n="heading">…</span></h1>`. Sin emoji. No hay `<script>` inline y no debe haberlo.
- Regla de `tests-js/english-code.test.js`: en `web/src/**/*.css` y tests no puede haber caracteres como á é í ó ú ñ. Los comentarios y nombres de test van en inglés. El HTML sí puede llevar español.

## Pasos
1. **Tokens en `:root`** (`web/src/styles.css`). Definir:
   - Colores: `--bg`, `--surface` (tarjeta), `--surface-next` (tarjeta destacada), `--text`, `--text-muted`, `--border`, `--accent`, `--on-accent`, `--link`, `--focus`.
   - Espaciado: `--space-1..5`.
   - Radios: `--radius-sm`, `--radius-md`, `--radius-pill`.
   - Sombras: `--shadow-sm`, `--shadow-md`.
   - Tipografía: `--font-body` y `--font-display`, ambas con pila de fuentes del sistema (sin webfonts ni dependencias); `--font-size-*`.
   - Paleta clara en `:root`. Paleta oscura en `@media (prefers-color-scheme: dark) { :root { … } }`. Mantener `color-scheme: light dark`.
   - Todos los colores (incluidos fondo y texto de `body` en ambos modos) salen de variables y son hex opacos, para poder calcular el contraste. Sustituir `opacity` y `rgba(128,…)` que afecten al texto por `--text-muted`. Los bordes decorativos pueden seguir con alpha.
2. **Paletas AA.** Mínimos que debe cumplir cada modo:
   - `--text` sobre `--bg`, `--surface` y `--surface-next`: ≥ 4.5 (objetivo ≥ 7).
   - `--text-muted` sobre `--bg` y `--surface`: ≥ 4.5.
   - `--accent`/`--link` sobre `--bg` y `--surface`: ≥ 4.5. Se usa como texto de enlaces y botones.
   - `--on-accent` sobre `--accent`: ≥ 4.5 (badge y `.selected`).
   - `--focus` sobre `--bg` y `--surface`: ≥ 3 (WCAG 1.4.11, componentes no textuales).
   - `--border` de controles (borde de botones y selects, que usan `--accent`) sobre `--bg`: ≥ 3.
   - Sugerencia de partida, a ajustar con el test. Claro: bg #faf7f2, surface #ffffff, text #1f1b16, accent #b93c0a. Oscuro: bg #14110f, surface #1f1a17, text #f3ede6, accent #ff9a52, on-accent #14110f. Si algún ratio no llega, el programador corrige el color, no el umbral.
3. **Cabecera con identidad.**
   - En `web/index.html`, dentro de `.brand`, añadir `<span class="brand-logo" aria-hidden="true">🎸</span>` antes del texto «Bolómetro».
   - Estilar `.brand` con `--font-display`, peso 800, tracking ligero y color `--accent`. Quitar el `opacity: 0.7` (resta contraste).
   - Opcional: un `<link rel="icon">` con un SVG como `data:` URI con 🎸. No es un `<script>`, no necesita dependencia y no debe romper el build. Si complica el CSP o Vite, omitirlo.
4. **Tarjetas.**
   - `.concert`: fondo `--surface`, `border-radius: var(--radius-md)`, `box-shadow: var(--shadow-sm)`, separación `margin-bottom` entre tarjetas en lugar de `border-bottom`.
   - `.concert.next`: mantener el borde izquierdo de acento y un fondo `--surface-next`.
   - `:hover` de la tarjeta: `--shadow-md`. Es solo un refuerzo visual y no transmite información por sí solo.
   - Botones y enlaces (`.tickets`, `.share`, `.add-to-calendar`, `.google-calendar`, `.retry`, `.nav`, `.clear-filters`): `:hover` con cambio de fondo (`--accent` suave/relleno) y texto con contraste AA.
   - En los botones rellenos en hover, `--on-accent` sobre `--accent` ya está cubierto por el test.
5. **Foco.** Regla global `:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }`. Unificar y borrar las reglas sueltas actuales (`.nav:focus-visible…`, `.share:focus-visible…`, etc.) conservando `#listing:focus:not(:focus-visible) { outline: none; }`. Los elementos con fondo de acento deben tener un foco distinguible (el `--focus` debe contrastar ≥ 3 también con `--surface`).
6. **Movimiento.** Todas las `transition` y `animation` (incluida `highlight-pulse` y el nuevo hover) dentro de `@media (prefers-reduced-motion: no-preference)`. Añadir además un `@media (prefers-reduced-motion: reduce)` que ponga `animation: none; transition: none` por seguridad.
7. **Tipografía.** Pila del sistema (`system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`) para el cuerpo. Para títulos, otra pila del sistema (por ejemplo `ui-rounded, "Avenir Next", system-ui, sans-serif`) con pesos y tamaños jerarquizados. Nada de `@font-face` remoto ni `@import`. `line-height` 1.5 en el cuerpo, `font-size` ≥ 1rem.
8. **Test de contraste** `tests-js/theme-contrast.test.js` (vitest, sin dependencias):
   - Lee `web/src/styles.css` con `node:fs`. Comentarios y nombres de test en inglés, sin caracteres españoles.
   - Helpers puros: `parseVars(block)` extrae `--nombre: #hex`; `luminance(hex)` y `contrast(a, b)` con la fórmula WCAG 2.x (sRGB lineal, `0.2126R+0.7152G+0.0722B`, `(L1+0.05)/(L2+0.05)`). Acepta `#rgb` y `#rrggbb`.
   - Extrae el bloque `:root { … }` (claro) y el bloque `:root` dentro de `@media (prefers-color-scheme: dark)` (oscuro), que se fusiona sobre el claro.
   - Tabla de pares (fg, bg, mínimo) del paso 2, ejecutada con `it.each` para ambos modos.
   - Aserciones de sanidad: los dos modos definen todas las variables requeridas, todas son hex opacos (para que sea calculable), y el helper devuelve 21 para negro sobre blanco y 1 para colores iguales.
   - Chequeos de CSS con regex: existe `:focus-visible` con `outline` de al menos 2px; todas las ocurrencias de `transition:` y `animation:` están dentro de un bloque `prefers-reduced-motion: no-preference` (o hay una regla `reduce` que las anula); no hay `@import` ni `url(http` (sin dependencias o fuentes remotas).
   - Si parsear el CSS con regex es frágil, extraer el bloque con un contador de llaves.
9. **Test de la cabecera.** Añadir a un test existente o nuevo (`tests-js/header.test.js`, happy-dom si hace falta) la comprobación de que `web/index.html` contiene 🎸 con `aria-hidden="true"`, no tiene `<script>` inline y mantiene `.brand` y `[data-i18n="heading"]`. Revisar que `tests-js/view.test.js`, `render.test.js` y `language-switcher.test.js` no dependan del HTML o del CSS cambiado.
10. **Verificación final.**
    - `npm test` (vitest, incluido `english-code`).
    - `python3 -m pytest -q`.
    - `npm run build`.
    - Revisión visual manual en `npm run dev` en claro y oscuro (DevTools: emular `prefers-color-scheme` y `prefers-reduced-motion`), con tabulación por teclado.
    - No tocar `VERSION` ni Jira.

## Tests que demuestran que funciona
- `tests-js/theme-contrast.test.js`: ratios AA en claro y oscuro, foco visible, movimiento condicionado, sin recursos externos.
- Cabecera con 🎸 y sin script inline.
- Suite existente en verde (`npm test`, `pytest`) y `npm run build` correcto.

## Datos de internet
No hacen falta. No interviene el `investigador`.

## Riesgos y dudas
- Contraste de `--accent` como texto sobre `--surface` y de `--on-accent` sobre `--accent` en el modo oscuro: el acento claro lleva texto oscuro, y puede que haga falta un `--accent` distinto para relleno y para texto. Si es así, separar `--accent` (texto/borde) y `--accent-fill`.
- El test lee el CSS con regex: se limita a hex opacos en las variables de color. Si se usa `color-mix()` o `rgba()` para texto, el test no lo verá. Evitarlo para texto.
- Los `<option>` dentro de `select` con fondo transparente: mantener la regla `.lang option { color: initial; }` o darles `background`/`color` explícitos en ambos modos.
- Sin selector manual claro/oscuro: se sigue `prefers-color-scheme` del sistema (fuera de alcance salvo que se pida).
- Los emoji se renderizan distinto según plataforma. Por eso va con `aria-hidden` y el texto «Bolómetro» sigue ahí.
- El estado `hover` en táctil no existe: ninguna información depende de él.
