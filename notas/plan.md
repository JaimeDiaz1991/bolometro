# Plan BOLO-150: franja «No te quedes sin entrada» en la portada

## Objetivo
Mostrar en la portada, tras «El próximo» y antes de la agenda, hasta 4 grupos de conciertos con acción de venta urgente o novedosa, calculados en el cliente con `saleState` y sin peticiones nuevas.

## Contexto verificado
- `saleState(concert, now, siblings)` (`web/src/shared/sale-state.ts`) da `kind` (`registration_open`, `presale_open`, `on_sale_soon`, `limited`, `back_on_sale`, `on_sale`...), `registrationEndsAt`, `opensAt`, `closesAt`, `nextSteps[]`, `isNew`, `isExtraDate`; `primaryAction()` da `register|presale|buy|remind|none`; `ACTION_KEYS` da las claves de acción; `saleTexts()` da el texto del sello. Ya existen los textos `sale*` en los locales.
- Helpers de fechas en `web/src/shared/dates.ts`: `madridToUtcMs`, `isPlainDate`, `isPlainTime`.
- Portada: `renderList` (`web/src/render.js` ~l.423-526) pinta `featuredSlot` (usa `canFeature` de `web/src/featured.js`, solo si `opts.featured`, activado en `app.js:502`) y luego `cityNote, heading, list`. La franja entra como un segundo slot justo detrás de `featuredSlot`.
- Favoritos: `favorites.list()` devuelve slugs; el concierto lleva `bandSlug` (como en `filters.js`).
- Reglas de CSS: capa `components`, tokens, nada inline, container queries (patrón de BOLO-108/113).

## Pasos (cada uno verificable)
1. **Puro** `web/src/ticket-strip.js` (sin DOM):
   - `export const GROUP_LIMIT = 8`, `URGENT_HOURS = 72`, `SOON_DAYS = 14`.
   - `deadlineMs(state)`: hora límite en ms (Madrid -> UTC con `madridToUtcMs`) de la acción relevante. Inscripción: `registrationEndsAt`. Preventa abierta: `closesAt` (`Infinity` si no hay). Apertura (`on_sale_soon`): `opensAt`.
   - `classify(concert, now, siblings)` devuelve `{ concert, state, group, deadline }` o `null`. Un concierto cae en UN solo grupo, por prioridad `urgent` > `soon` > `last` > `new`:
     - `urgent` («Ahora o nunca»): `registration_open` con cierre <= now+72 h exactas (`<=` 72*3600000 ms, y `> now`); `on_sale_soon` con apertura dentro de 72 h; cualquier `presale_open`.
     - `soon` («Próximas ventas»): `on_sale_soon` con apertura > 72 h y <= 14 días (`14*24 h` exactas).
     - `last` («Últimas entradas y vuelven a salir»): `kind` `limited` o `back_on_sale`.
     - `new` («Recién anunciados»): `state.isNew`. Con `isExtraDate` lleva el sello «Nueva fecha».
     - Se descartan `cancelled`, `postponed`, `sold_out`, pasados (`unknown`).
   - `buildStrip(concerts, { now, favorites })` devuelve `[{ id, items }]` en el orden de los 4 grupos, solo con los no vacíos. Orden dentro de cada grupo: favoritos primero (`favorites` = Set de slugs, por `bandSlug`), luego `urgent` y `soon` por `deadline` ascendente, `last` y `new` por fecha del concierto; desempate estable por fecha y slug. Recorte a 8 por grupo después de ordenar. Devuelve `[]` si no hay ninguno.
   - `canShowStrip(state)` reutiliza `canFeature` (sin filtros, búsqueda, día ni ciudad del mapa).
   - `STRIP_HREF = "/"` con la constante `// TODO: /entradas cuando exista`.
2. **Locales** `web/src/locales/{es,en}.json`: `stripTitle` («No te quedes sin entrada» / «Don't miss your tickets»), `stripUrgent`, `stripSoon`, `stripLast`, `stripNew`, `stripSeeAll`, `stripSeeAllFor` (con el nombre del grupo: «Ver todo: {{group}}»), `stripCardLabel`, `saleNewDate` si no existe (reutilizar `saleNew`/`saleExtraDate` si ya están). Los sellos y acciones reutilizan `saleTexts` y `ACTION_KEYS`. Test de paridad es/en ya existente.
3. **Vista** `web/src/ticket-strip-view.js`, `renderTicketStrip(concerts, { now, favorites, siblings })`:
   - `<section class="ticket-strip" aria-labelledby="strip-title">` con `h2#strip-title`. Por grupo: `<div class="strip-group">` con `h3` y `<ul class="strip-list">` de `li.strip-card` (lista normal, sin roles de carrusel). Enlace «Ver todo» por grupo (`a[data-link]` a `STRIP_HREF`).
   - Tarjeta compacta: grupo (`.strip-band`), ciudad, fecha corta, sello `.strip-stamp` con el texto de `saleTexts()[0]` (incluye la hora límite), «Nueva fecha» si `isExtraDate`, y una acción principal según `primaryAction`: enlace `a.strip-action` (Inscribirme/Preventa/Entradas con `registrationUrl`/`presaleUrl`/`buyUrl`, `rel="noopener noreferrer"`) o, para `remind`, enlace a la ficha `/conciertos/:slug` (el menú «Avísame» llega con BOLO-149). Nombres accesibles con grupo, ciudad y fecha, empezando por el texto visible (WCAG 2.5.3). Sin imágenes externas ni avatar remoto.
   - Devuelve `null` si `buildStrip` da `[]`.
4. **Integración** en `render.js`: `const stripSlot = el("div", { class: "strip-slot" })`; en `paintList`, `stripSlot.replaceChildren(...(wantFeatured && canShowStrip(state) ? [renderTicketStrip(listed, ...)] : []))`. Se calcula sobre `listed` (ya sin filtros, por `canShowStrip`). El slot va en `nodes.push(featuredSlot, stripSlot, cityNote, ...)`. Sin `fetch` nuevo. Reloj en el cliente: `new Date()`.
5. **CSS** al final de `web/src/styles.css`, capa `components`, solo con tokens (sin literales nuevos; revisar `tests-js/tokens-baseline.json`):
   - `.ticket-strip`: contenedor con `container-type: inline-size`, `margin-block`, y `min-height` reservado por `--strip-h` (token nuevo en `tokens/`, `npm run build:tokens`) para evitar CLS.
   - Móvil: `.strip-list { display: flex; overflow-x: auto; scroll-snap-type: x mandatory; gap; padding-inline }`, `.strip-card { flex: 0 0 82%; scroll-snap-align: start }` para que la siguiente asome. `overscroll-behavior-x: contain` y `scrollbar-width: thin`.
   - `@container (min-width: 40rem)`: `display: grid; grid-template-columns: repeat(2, 1fr)`; `@container (min-width: 64rem)`: 3 columnas, sin overflow.
   - `.strip-action` y `.strip-all` con `min-height: var(--target)` (>= 44 px). Foco con el anillo único de BOLO-112. Colores del sello con tokens `--red`/`--ink`/`--paper`.
6. **Docs**: línea «Franja de venta (BOLO-150)» en `CLAUDE.md` (Estructura) y nota en `docs/` si procede. Anotar que `STRIP_HREF` pasa a `/entradas` cuando exista.

## Tests
- `tests-js/ticket-strip.test.js` (vitest, fixtures sintéticas con `now` fijo y `sale` según BOLO-144):
  - 72 h exactas: inscripción que cierra en `now+72h` entra en `urgent`; en `now+72h+1min` no entra; con `on_sale_soon` a 72 h exactas entra en `urgent`, y a 72 h + 1 min pasa a `soon`.
  - 14 días exactos: dentro de `soon`; 14 d + 1 min fuera. Una preventa abierta sin fin entra en `urgent`.
  - `limited` vigente y `back_on_sale` caen en `last`; `limited` caducado (más de 3 días) no.
  - `isNew` en `new`; `isExtraDate` marca «Nueva fecha». Un concierto va a un solo grupo (prioridad).
  - Favoritos primero dentro de cada grupo; orden por hora límite; recorte a 8 por grupo con 12 elementos.
  - Grupos vacíos omitidos; todos vacíos = `[]`; cancelado/agotado/pasado excluidos.
  - `canShowStrip` es falso con filtro, `q`, día o `mapCity`.
- `tests-js/ticket-strip-view.test.js` (happy-dom): `section[aria-labelledby]` apunta a un `h2`; `ul`/`li`, sin `role="region"`/`carousel`/`aria-roledescription`; sin `<img>` ni `style=`; enlaces externos con `rel`; sin franja con filtros; reutiliza `no-unsafe-dom`. Textos en es y en en.
- `tests-js/render` existente: la portada sin datos de venta no añade `.ticket-strip` (no hay cambios de layout).
- `e2e/ticket-strip.spec.js` (Playwright, escribir, sin ejecutar; fixtures con `page.route('/api/concerts', ...)` y reloj fijado con `page.clock`):
  - 375 px: `scroll-snap-type` contiene `x mandatory`; la 2.ª tarjeta asoma (`left < viewport width`); `scrollWidth` del documento `<=` `clientWidth` (sin scroll de página); acciones con alto >= 44 px.
  - 1280 px: la lista es `display: grid` con 2-3 columnas; sin scroll horizontal; orden DOM = orden visual.
  - La franja está entre `.featured` y `#concerts`; con `?q=` o `?city=` desaparece; el CLS del slot `<` 0.05 (mide con `PerformanceObserver`).
- `npm run check` (lint+tipos+tests+build) y `python3 -m pytest -q`.

## Datos reales
No hacen falta. No hay peticiones nuevas. Hasta que existan datos reales de venta (BOLO-144 ya valida el modelo, pero `data/` puede no tener `sale`), la franja no se pinta en producción.

## Riesgos y dudas
- Todos los conciertos reales pueden carecer de `sale`/`announced_on`: la franja sería invisible. Comprobar con `data/*.json`. Si solo hay `isNew`, saldría «Recién anunciados» (revisar que `announced_on` exista).
- `/entradas` aún no existe: «Ver todo» va a `/` (la agenda sin filtros). Duda: ¿se prefiere ocultar «Ver todo» hasta entonces? El plan lo muestra enlazado a `/`.
- La acción `remind` («Avísame») depende de BOLO-149: aquí enlaza a la ficha; confirmar contra su estado final.
- La reserva de altura (`--strip-h`) es una estimación sin medición real: ajustar tras `npm run test:e2e`. Sin verificar en navegador real (scroll-snap, container queries).
- `now` en el cliente puede diferir del servidor; `/api/concerts` se cachea hasta medianoche, así que la clasificación se hace siempre en el cliente.
- El Worker/SEO no cambia: el `<noscript>` de la portada no incluye la franja.
