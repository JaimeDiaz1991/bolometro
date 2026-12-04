# Plan BOLO-67: compactar la tarjeta de concierto en móvil (375x812)

## Objetivo
Reducir >=50 % la altura de cada tarjeta en móvil: acción principal visible («Entradas» o «Ficha» si no hay entradas), menú «⋯» con Cómo llegar, Añadir al calendario (Apple/Outlook .ics o Google) y Compartir, y conciertos agrupados por mes con cabeceras sticky.

## Decisiones de diseño
- Los elementos de acción siguen en el DOM dentro del menú (`hidden` al cerrar), con las mismas clases clave (`.share`, `.add-to-calendar`, `.google-calendar`, `.directions`) y los mismos `aria-label` actuales (grupo, sala, ciudad, fecha; empiezan por el texto visible, WCAG 2.5.3). Así los tests actuales siguen valiendo casi sin cambios.
- Escritorio (>=640px): se mantiene el diseño actual (menú desplegado en línea vía CSS), para no alterar el escritorio. Solo en móvil el botón «⋯» muestra/oculta el menú. Alternativa más simple: «⋯» en todos los anchos; decidir en la implementación y documentarlo.
- Tocar la tarjeta para expandirla: NO se implementa (valorado y descartado: añade un patrón táctil sin nombre accesible claro y choca con enlaces/favoritos). Quedará anotado en el ticket.
- «Añadir al calendario» pasa a ser un submenú con 2 entradas: «Apple / Outlook (.ics)» (botón, descarga) y «Google Calendar» (enlace externo). Se evita el submenú anidado real: dentro del mismo panel, con un grupo etiquetado `role="group"`, para simplificar teclado.
- Patrón de menú: botón disclosure (NO `role="menu"`, que exige gestión compleja de flechas): `button.more-actions` con `aria-expanded`, `aria-controls` al panel `ul.actions-menu`, y los elementos como `<li>` con botones/enlaces normales. Tab recorre las opciones.
- Eventos fuera de `innerHTML`; sin script inline.

## Pasos
1. Nuevo `web/src/actions-menu.js`: `renderActionsMenu({ id, label, items })` -> botón «⋯» + panel. Comportamiento: clic alterna `aria-expanded` y `hidden`; Escape cierra y devuelve foco al botón; clic fuera o foco que sale (`focusout`) cierra; al abrir un menú se cierra el otro abierto (un único listener global, como en `favorites`); tras activar una opción: se cierra y el foco vuelve al botón (la acción de compartir anuncia en `.share-status`).
2. `web/src/render.js` `concertItem`: estructura `details` -> fila de acciones `.concert-actions` con [Entradas | Ficha] primaria + botón «⋯»; mover Cómo llegar, calendario (.ics + Google) y Compartir al panel. Si `off` (cancelado/aplazado): sin Cómo llegar ni calendario; si solo queda Compartir, el menú sigue. `calendarActions` devuelve las dos opciones (o null si fecha inválida). Si no hay `ticket` y no hay `slug` (ficha de concierto, `pageLink=false`), la primaria cae a Cómo llegar. Ids únicos del panel derivados de `anchor`.
3. `render.js` `renderList`: agrupar `listed` por mes (`c.date.slice(0,7)`): `<li class="month-group">` con `<h3 class="month-heading">` (texto `monthText`) + `<ul>`; o, para no romper `ul#concerts > li.concert`, insertar `<li class="month-heading" role="presentation">`... Preferido: `h3` sticky dentro de `<li class="month-group">` con `ul` anidada; actualizar selectores de tests que cuenten `#concerts > li`. Solo con >1 mes en la lista; `renderConcertCard` no agrupa. `top` de la sticky debe respetar la altura de cabecera; `scroll-margin-top` para anclas.
4. `web/src/styles.css`: compactar padding/gaps en `@media (max-width: 639px)`, acciones en una sola fila con objetivos táctiles >=44x44 px (24 px mínimo WCAG 2.5.8; ver `e2e/target-size.spec.js`), panel absoluto/en flujo bajo la fila, `.month-heading { position: sticky; top: 0 }` con fondo opaco y contraste en claro/oscuro; foco visible; ocultar texto repetido (notas largas siguen visibles). Objetivo medible: altura de tarjeta en 375px <=50 % de la actual.
5. Locales `es.json` y `en.json`: `moreActions` («Más acciones»), `moreActionsFor` («Más acciones: concierto de {{band}} en {{place}}, {{date}}»; debe empezar por el texto visible «Más»/«More»; el glifo «⋯» con `aria-hidden`), `calendarIcs` («Apple / Outlook (.ics)») y `calendarIcsFor`, `monthGroupHeading` si procede; mantener `addToCalendarFor`/`googleCalendarFor`. Test de paridad de claves existente debe pasar.
6. Revisar `calendar-render.js`/`view.js` solo si el agrupado choca con la selección de día (`paintList` rehace la lista; el foco no cambia).
7. Documentar en `CLAUDE.md` (línea de Estructura, BOLO-67) y `docs/accesibilidad-revision-manual.md` (menú disclosure).

## Tests
Vitest (`tests-js/`, happy-dom):
- Nuevo `actions-menu.test.js`: abre/cierra con clic, `aria-expanded` y `hidden` sincronizados, Escape cierra y devuelve foco, clic fuera cierra, abrir uno cierra otro, activar opción cierra y devuelve foco.
- Ajustar `render.test.js`, `share-render.test.js`, `add-to-calendar-render.test.js`, `directions-render.test.js`, `ticket-other-bands.test.js`, `favorites-*`: abrir el menú antes de pulsar, o consultar sin depender de visibilidad; aria-labels sin cambios (mantener aserciones de nombre accesible con grupo/sala/ciudad/fecha).
- Nuevo test de agrupado por mes: cabeceras, orden, sin cabecera con un solo mes, selección de día y filtros siguen funcionando; `renderConcertCard` sin cabeceras.
- Cancelado/aplazado: sin direcciones ni calendario; sin entradas: primaria alternativa.
- Test de i18n: claves nuevas en es y en.
E2E (Playwright + axe, `e2e/`): `a11y.spec.js` con menú abierto y cerrado (4 proyectos claro/oscuro x escritorio/móvil), `aria.spec.js` (nombre accesible empieza por texto visible, `aria-expanded`/`aria-controls` válidos), `target-size.spec.js` para «⋯», y una medición en 375x812: altura portada y de tarjeta (umbral <=50 % de la actual; portada ~15.236 px -> objetivo <~7.500 px). Sticky no tapa el foco (WCAG 2.4.11).
Ejecutar: `python3 -m pytest -q`, `npm test`, `npm run test:e2e`.

## Datos externos
No hacen falta; no interviene el investigador.

## Riesgos y dudas
- Accesibilidad: foco al cerrar/abrir, Escape, `focusout` al tabular fuera, lector de pantalla (anuncio del compartir tras cerrar el menú, la región viva `.share-status` debe persistir), nombre accesible 2.5.3, tamaño de objetivo, contraste de cabeceras sticky, 2.4.11 foco no oculto por sticky, reflow a 320 px y zoom 400 %.
- Panel en flujo vs. absoluto: el absoluto puede quedar recortado por `overflow` o tapado por la cabecera sticky; preferir en flujo (la tarjeta crece al abrirse).
- Cambio de estructura `#concerts > li` por el agrupado: puede romper tests, `calendar-render` (scroll al concierto, anclas `#id`, `tabindex=-1`) y el e2e de favoritos; revisar `uniqueAnchors` y los foco-tras-repintado.
- Ocultar acciones tras un clic extra baja la descubribilidad de calendario/compartir (análisis analítico `analytics.js` no cambia, pero los eventos `track` deben seguir disparándose).
- Ficha `/conciertos/:slug` reutiliza `concertItem`: comprobar que no pierde acciones (ahí hay espacio; valorar mostrar todo en línea).
- Duda para el orquestador: «⋯» solo en móvil o en todos los anchos (el plan asume solo móvil, con CSS).
