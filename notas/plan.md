# Plan BOLO-151: página /entradas (agenda de ventas)

Objetivo: ruta indexable `/entradas` (y `/en/entradas`) que agrupa la agenda por hito de venta, con filtro de servidor `?sale=` en la API.

## Pasos (cada uno verificable)
1. Lógica pura de secciones: nuevo `web/src/sales-agenda.js` (`buildSalesAgenda(concerts, {now, favorites})` -> secciones `registration|presale|soon|limited|back|new`, solo no vacías; `groupByMilestoneDay` para «Próximas ventas» con hora por fila). Reutiliza `saleState`/`saleTexts` de `web/src/shared/sale-state.ts` y `classify`/`deadlineMs`/`SOON_DAYS` de `web/src/ticket-strip.js` (no duplicar umbrales). Test `tests-js/sales-agenda.test.js`: vacío, agrupado por día, orden por cierre más cercano, favoritos.
2. API servidor: `worker/sale-filter.js` (puro; espeja la clasificación del cliente, `soon` = hitos en 14 días, `new` = `announced_on` <=14 días, `back` = historial sold_out->on_sale 30 días como en `worker/ical.js`). Cablear `sale=` en `/api/concerts` (valor inválido -> 400) y añadir `sale` a la clave de caché de filtros conocidos. Documentar en `docs/openapi.yaml`. Tests Worker en `tests-js/` (filtro por valor, 400, clave de caché).
3. Rutas: `web/src/shared/paths.ts` (`SALES_PATH = "/entradas"`), `router.js` (`/entradas`, `/en/entradas` vía `stripLangPrefix`), `head.js` (título/metas), `site-nav.js` (enlace opcional «Entradas»; si amplía el alcance, omitir). Test de router.
4. Vista: `web/src/sales-view.js` (`renderSalesView`): `h1` + `h2` por sección no vacía; fila = reutilizar `renderConcertCard`/fila de `render.js`; filtros ciudad/área, estilo y `?fav=1` reutilizando `filters.js` (`applyFilters`, `readFilters`) y `filter-bar.js` sin buscador de fechas. Meses -> días con `h3` pegajoso (clase como `.month-heading`, estilos en capa `components`, solo con tokens). Textos en `web/src/locales/{es,en}.json`.
5. Botón favoritos: si `favorites` no vacío, «Añadir todas las fechas de venta de mis favoritos a mi calendario» -> enlace al feed existente `/ical/favorites.ics?g=` (`web/src/shared/ical.js`/`subscribe.js`; el feed de BOLO-149 ya incluye hitos de venta; comprobar y, si no, pasar `?sale=1` mínimo en `worker/ical.js`).
6. Vacío honesto: texto exacto del ticket + enlace a `/` (localizado con `localHref`). `aria-live` solo vía `#filter-announcer`.
7. Worker: `worker/index.js` (`isFrontRoute` y `run_worker_first` en `wrangler.jsonc`: `/entradas`, `/en/entradas`), `worker/seo.js` (`FIXED_PATHS.sales`, metas ES/EN desde `en.json`, entrada indexable en sitemap con `xhtml:link`), JSON-LD en `worker/jsonld.js` (`buildItemList`: `ItemList` de `MusicEvent` con `offers.validFrom` desde el hito de venta; se inyecta como `application/ld+json` ya soportado por la CSP). `worker/vitals.js` `ROUTES` + `/entradas`. Tests: metas, sitemap (con alternates), 404 de `/en/api`, JSON-LD.
8. Franja: `STRIP_HREF = "/entradas"` en `web/src/ticket-strip.js`; actualizar test de la franja y el e2e `ticket-strip.spec.js`.
9. e2e `e2e/sales-page.spec.js` (navegar desde la franja, favoritos con botón, vacío con fixture sin ventas, axe en claro/oscuro). Escribirlo, ejecutar solo si hay navegador disponible.
10. Docs: CLAUDE.md (línea BOLO-151), `docs/openapi.yaml`, `docs/accesibilidad-revision-manual.md` (una línea).

## Tests que lo demuestran
`python3 -m pytest -q` (sin cambios de datos), `npm run check` (lint, tipos, vitest, build), tests nuevos de router/Worker/agenda, e2e + axe (`npm run test:e2e`, puede quedar sin ejecutar y se anota).

## Datos reales
No hacen falta investigaciones. Los fixtures de venta salen de los campos de BOLO-144 en `data/` (si no hay conciertos con `sale`, usar fixtures sintéticos en tests).

## Riesgos / dudas
- BOLO-145 (`ticket_check.availability`) no está implementado: `limited`/`back` se derivan de `status`/`history`; revisar nombres reales en `sale-state.ts` antes de codificar.
- La clasificación existe en cliente (strip) y servidor: mantenerlas coherentes con un test espejo con los mismos casos.
- Cache de `/api/concerts` termina a medianoche, pero los hitos tienen hora: `sale=` con horas debe usar el reloj cliente para el reparto final; el servidor solo prefiltra por día de Madrid.
- Enlace en nav y `/en/entradas` en sitemap: alcance mínimo, solo lo que pide el ticket.
- Sin verificar en navegador real, como el resto del cartel.
