# Plan BOLO-110 - Cartel 5/7: barra fija, panel «Filtros», chips y filtros activos

## Objetivo
Sustituir los 7 filtros apilados por barra sticky + panel «Filtros» + chips de estilo + línea de estado, sin cambiar la URL ni la lógica de filtrado.

## Decisiones
- Solo front. No cambian `readFilters`/`writeFilters`/`sanitizeFilters`/`cleanInvalidParams` ni la API.
- Código nuevo en `web/src/filter-bar.js`: mover desde `render.js` `selectField`, favoritos, festivales, `nearControls`, `viewToggle` y `renderFilters`; importar desde `render.js`.
- DOM (hijos directos del contenedor, en orden): `form.filters[role=search]` (barra: buscador, `#filters-toggle`, `.view-toggle`, `dialog#filters-panel.sheet.filters-sheet`), `div#filter-style.style-chips[role=group]`, `.filter-status`, mapa, calendario, resto.
- Se conservan ids y clases: `#filter-month`, `#filter-near`, `#filter-radius` (selects), `#near-me`, `#filter-fav`, `#filter-festivals`, `#view-list`, `#view-map`, `.count`, `#no-concerts`, `.clear-filters`.
- N de «Filtros (N)» cuenta ciudad, mes, cerca, favoritos y festivales ocultos (estilo y `q` ya se ven fuera).

## Pasos
1. Buscador (`search-box.js`): label `.visually-hidden` (añadir la clase al selector existente `.search-status`, sin literales nuevos), `enterkeyhint="search"`; Enter sin opción activa llama `onQuery(texto, { submit: true })`. En `render.js`, con submit el foco va a `#concerts` (`tabindex="-1"`), lo que cierra el teclado; elegir una sala igual. Escape no mueve el foco a la lista. Sigue habiendo un solo `aria-live` en la caja.
2. Panel: `#filters-toggle` con `aria-expanded`/`aria-controls`. Dentro: asa decorativa (`aria-hidden`), título, «Cerrar» (`data-sheet-close`), `.sheet-body` y `.sheet-footer` con `.clear-filters` (disabled sin filtros) y «Ver N conciertos» (`data-sheet-close`).
   - Ciudad: `div#filter-city[role=group][aria-labelledby]` con botones `data-city` y `aria-pressed` («Todas» = ""), etiqueta `metroArea` como hoy.
3. Apertura: móvil con `initSheet`/`openSheet` (modal, tocar fuera cierra). Escritorio (`matchMedia` min-width, protegido si no existe) con `dialog.show()` bajo la barra; Esc y clic fuera cierran a mano (un solo listener global).
4. Repintado: `renderList` reemplaza todo el DOM. Guardar `state.panelOpen`; tras `replaceChildren`, reabrir el diálogo nuevo y devolver el foco al control pulsado (en ciudad: el botón con el mismo `data-city`). Al cerrar: `panelOpen=false`, `aria-expanded=false`, foco a `#filters-toggle`. Al reabrir no repetir la animación de entrada (clase `.no-anim`).
5. Chips (solo con `styles`): «Todos» + `button[data-style][aria-pressed]` con texto «Folk 4», clase `styleTint(slug, styles)`, `disabled` si 0 conciertos y no está activo (nombre accesible con `styleNoConcerts`). Pulsar el activo lo quita. En `app.js` `onStyleChange`, enfocar `#filter-style [aria-pressed="true"]`.
6. Línea de estado: `.count` + « · Datos comprobados el {fecha}» (`formatDate(view.updated)`, en un span aparte para que `.count` siga siendo solo el número). Etiquetas `button.filter-tag` por estilo, ciudad, mes, `q`, cerca, favoritos y festivales, con «✕» `aria-hidden` y `aria-label="Quitar filtro: X"`. Las notas de día y de ciudad del mapa no cambian.
7. Anuncio: nodo único `#filter-announcer[role=status]` (visualmente oculto) en `document.body`, que sobrevive a repintados y recargas por estilo. Tras un cambio del usuario: «{etiqueta}: N conciertos» (al quitar: «N conciertos»). No anunciar en la carga inicial. Quitar `aria-live` de `.count` para no duplicar.
8. Vacío: `#no-concerts.empty` en negativo, con título «Nada en cartel con estos filtros» + el texto actual de `emptyText` + botón `.empty-clear` «Quitar filtros» (y `suggestBandLink` con `q`). Sin filtros activos: texto actual sin título ni botón.
9. «Solo favoritos (N)»: N = `favorites.list().length`, repintado en `paintFavoritesFilter`.
10. CSS (`styles.css`, antes del bloque final BOLO-101; solo tokens):
    - `.filters` sticky `top:0`, fondo `--paper`, `border-bottom: var(--line-thick) solid var(--ink)`, z-index sobre `.month-heading`.
    - Móvil: buscador 100% y debajo botones (Filtros al 50% o repartido con Lista/Mapa). `@container (min-width: 560px)`: una fila.
    - `--search-bar-h` (hoy `0px`) sobrescrito con `calc()` de tokens según ancho, para que el mes se pegue debajo.
    - Chips: `overflow-x:auto`, `scroll-snap-type:x proximity`, `scrollbar-width:none`, margen negativo + padding. Chips no sticky. Barra + chips <= ~170px en 375px. Objetivos >= `--target`/44px.
    - Compactado: `@supports (animation-timeline: scroll())` dentro de `prefers-reduced-motion: no-preference`, solo padding/sombra.
    - Quitar CSS muerto de `.filters`/`.filter` y, si encoge, regenerar baseline (`node scripts/update-tokens-baseline.mjs`). Conservar el bloque `base-select` y la regla `.clear-filters:disabled` (tests).
11. Locales es/en: `filtersButton`, `filtersTitle`, `filtersShow_one/_other`, `filtersCheckedOn`, `removeFilter`, `filterAnnounce`, `emptyTitle`; reutilizar `close`, `clearFilters`, `allCities`, `allStyles`.
12. `CLAUDE.md`: una línea BOLO-110 (con pendientes).

## Tests
Se rompen y hay que actualizar:
- `filters-render.test.js`: `#filter-city`/`#filter-style` dejan de ser select (valor, `options`, `label[for]`), y `aria-live` de `.count`.
- `app-routes.test.js` (~212-260), `day-filter.test.js` (~75), `favorites-e2e.test.js` (~125-132), `home-bands-filters.test.js` (`choose("#filter-city")`): pasar a clic en botones.
- `render.test.js` ~142 (`form.filters + section.calendar`); revisar `nearby-ui`, `search-box` y `favorites-a11y` (axe).
- `e2e/aria.spec.js` (~44): nuevo snapshot; revisar `e2e/target-size.spec.js`.

Nuevos:
- `tests-js/filter-bar.test.js`: atributos del buscador y foco a `#concerts` con Enter; N y `aria-expanded`; panel sigue abierto tras elegir ciudad; chips (recuento, tinta, disabled, URL `estilo`); etiquetas y su ✕; anuncio «Indie: 9 conciertos»; vacío con botón.
- `filters.test.js` (URL) debe pasar sin cambios.
- `e2e/filter-bar.spec.js` a 375px (escrito, no ejecutado): abrir la hoja y cerrar tocando fuera y con «Ver N», filtrar por ciudad, medir barra+chips <= 170px, captura.
- Cierre: `npm run check`.

## Datos de internet
Ninguno.

## Pendiente (fuera de esta pasada)
- `::scroll-button` en los chips.
- Botón «Fechas» (Cartel 6/7): el mes queda dentro del panel.
- «Reaparece al subir» según dirección: `scroll()` solo conoce la posición, así que se compacta al alejarse del inicio y se expande al volver. La dirección exigiría JS o `scroll-state()`.
- Verificación en navegador real.

## Riesgos
- Repintado con el diálogo abierto (foco, parpadeo): lo cubre el paso 4. El cambio de estilo recarga datos, pero los chips están fuera del panel.
- happy-dom no calcula layout ni `matchMedia` fiable: alturas y sticky solo se comprueban en e2e.
- La ficha de grupo y la ruta de estilo comparten `renderList`: allí la barra va sin buscador ni favoritos, como hoy.
