# Plan BOLO-89: página propia por concierto con JSON-LD MusicEvent y Offer

## Objetivo
Cada concierto tiene una ficha indexable en `/conciertos/:slug` (solo ES) con JSON-LD `MusicEvent` + `Offer` generado en el Worker desde el pipeline verificado de BOLO-85, enlazada desde las tarjetas y presente en el sitemap con `lastmod = checked_on`.

## Decisiones
- i18n por ruta NO existe: el idioma va en localStorage (`bolometro.lang`, `web/src/i18n.js`), no en la URL. Por tanto solo se crea `/conciertos/:slug` (ES). No se crea `/en/concerts/:slug`; la ficha se pinta en el idioma activo del front, pero el JSON-LD y las metas inyectadas por el Worker van en español (igual que `/bands/:slug` en `seo.js`).
- Agotado: ya existe `status: "sold_out"` en data (Lagwagon Madrid, Sala LAB, 2027-02-20, `data/bands/lagwagon.json` l.63; STATUSES = sold_out/cancelled/postponed/free en `src/concerts.py` y `worker/concerts.js`). NO hace falta campo nuevo.
- No hay dirección postal en data: `Place.name = venue`, `address = PostalAddress{addressLocality: city, addressCountry: "ES"}` (sin calle; se documenta como limitación). No se inventa nada.
- OG por concierto: se omite imagen; sí title/description/canonical/og:* de texto vía `renderHead`.
- Concierto pasado: la ficha responde 200 (URL estable) con `eventStatus` normal, pero fuera del sitemap. Slug desconocido: 200 + noindex (convención actual; el front pinta el 404).

## Slug del concierto (único y estable)
Formato: `{band.slug}-{slug(city)}-{slug(venue)}-{YYYY-MM-DD}`, p. ej. `itaca-band-burgos-anden-56-2027-02-05`.
- `slugify`: NFD, quitar marcas, minúsculas, `[^a-z0-9]+` -> `-`, recortar guiones; debe cumplir `^[a-z0-9]+(-[a-z0-9]+)*$`.
- Depende solo de contenido (no del índice), así que no cambia al reordenar el JSON. Si cambia venue/city/fecha se considera otro concierto (limitación aceptada y documentada en data/README.md).
- Colisión (mismo grupo, ciudad, sala y día, dos pases): se añade sufijo `-2`, `-3` por orden de `time` (nulo al final) dentro del grupo de colisión; el primero queda sin sufijo.
- Módulo puro `worker/concert-slug.js`: `concertSlug(band, concert)` y `assignConcertSlugs(band)` (devuelve conciertos con `slug`). Lo usa `repository.js`.

## Pasos
1. `worker/concert-slug.js` (nuevo) con `slugify`, `concertSlug`, `assignConcertSlugs`.
2. `worker/repository.js`: nuevo `getConcert(slug)` (async; busca en TODOS los conciertos, pasados incluidos; devuelve `{...concert, slug, band:{slug,name}}` o null) y `listAllConcerts()` para el sitemap. `listConcerts` añade `slug` a cada concierto; `sanitizeConcert` (`worker/concerts.js`) lo expone para que el front enlace sin recalcularlo.
3. `worker/jsonld.js` (nuevo, puro): `buildMusicEvent(concert, { origin })` -> objeto JSON-LD:
   - `@context`, `@type: MusicEvent`, `name` = `"{band} en {city}"` (o `{band} · {venue}`), `url` = ficha canónica.
   - `startDate`: con hora -> `YYYY-MM-DDTHH:MM:00+01:00|+02:00` (offset de Europe/Madrid calculado con `Intl` para esa fecha, DST correcto); sin hora -> solo `YYYY-MM-DD`.
   - `doorTime`: solo si `doors` existe (mismo formato con offset).
   - `eventStatus`: `https://schema.org/EventScheduled` por defecto; `cancelled` -> `EventCancelled`; `postponed` -> `EventPostponed`. (`sold_out` y `free` siguen siendo EventScheduled.)
   - `location`: `Place` + `PostalAddress` (ver arriba).
   - `performer`: `MusicGroup{name}` (+ `url` de `/bands/:slug`).
   - `offers`: solo si hay `ticket_url` válido https (ya anulado por `sanitizeConcert` si `ticket_check` es broken/mismatch) y el concierto no está cancelado/aplazado. `Offer{url, availability, validFrom?}`; `availability` = `https://schema.org/SoldOut` si `status==="sold_out"`, si no `InStock`. `price` + `priceCurrency` SOLO si `price` pasa `normalizePrice` Y está fresco (`checked_on` <= 14 días respecto a hoy Madrid, mismo criterio que `PRICE_STALE_AFTER_DAYS` / `web/src/staleness.js`) Y `source` https; `price` = `price.min` como número (`lowPrice/highPrice` con `AggregateOffer` solo si `max>min`; si no, `Offer` simple). Sin precio verificado: se omite `price` y `priceCurrency` (nunca `0`). `free` -> `price: 0` solo si status `free`.
   - `validFrom`: `price.checked_on` NO es fecha de apertura de venta; solo se emite si hay un campo real. Propuesta mínima: omitirlo por ahora (no existe `sales_start` en data) y dejarlo documentado como riesgo; si hay hueco, campo opcional `on_sale_from` (AAAA-MM-DD) validado en `src/concerts.py` y `worker/concerts.js`.
   - Escapar al incrustar: `JSON.stringify(...).replace(/</g, "\\u003c")` (evita cierre de `<script>`).
4. `worker/seo.js`: `pageMeta({route:"concert", ...})` (title `Bolómetro · {band} en {city} ({fecha})`, description, url `/conciertos/{slug}`); `renderHead` acepta `jsonld` e inyecta `<script type="application/ld+json">` antes de `</head>`; `buildSitemap` recibe `concerts` futuros y añade `/conciertos/{slug}` con `lastmod = checked_on`; `concertNoscript` con texto plano escapado.
5. `worker/index.js`: ruta `/^\/conciertos\/([^/.]+)\/?$/` en SPA + `withMeta` (kind `concerts`); `textFile` pasa conciertos al sitemap. Actualizar comentario de cabecera.
6. `wrangler.jsonc`: añadir `"/conciertos/*"` a `run_worker_first`.
7. Front: `web/src/router.js` (`parseRoute` -> `{name:"concert", slug}`), `web/src/head.js` (`pathOf`, textos), `web/src/concert-view.js` (nuevo: ficha con fecha, sala, ciudad, precio, entradas, mapa, calendario, enlace al grupo; 404 si el API no lo conoce), `web/src/main` (o donde esté el despacho de rutas) y `locales/{es,en}.json` (mismas claves). Nada de `innerHTML` con datos.
8. API: `GET /api/concerts/:slug` (200 con el concierto saneado + `band`, 404 si no existe; ETag/caché como el resto) en `worker/index.js`; documentarlo en `docs/openapi.yaml`.
9. Tarjetas: en `web/src/render.js` `concertItem` añade enlace `a[data-link]` a `/conciertos/{slug}` (p. ej. sobre la fecha/lugar con texto accesible «Ver ficha del concierto»); `favorites-view`/`calendar-render` heredan si usan `concertItem`.
10. Docs: `CLAUDE.md` (estructura: ficha, slug, JSON-LD), `data/README.md` (regla del slug y de los offers), `docs/openapi.yaml`.
11. Subida de versión NO (la hace el despachador).

## Tests
Python: `tests/test_concert_slugs.py` -> recorre `data/bands/*.json`: todos los slugs de concierto cumplen el patrón y son únicos globalmente (cubre el mismo cálculo si se replica; si el cálculo vive solo en JS, este test se hace en vitest y se omite en pytest).
Vitest (`tests-js/`):
- `concert-slug.test.js`: ejemplo `itaca-band-burgos-anden-56-2027-02-05` (acentos, ñ, símbolos), colisión con sufijo, estabilidad al reordenar, unicidad sobre todo `data/`.
- `jsonld.test.js` (3 muestras exigidas, con fixtures sintéticos más datos reales):
  1. Con precio fresco y verificado -> `price`, `priceCurrency: "EUR"`, `InStock`, `url`.
  2. Sin precio (o precio caducado >14 días / sin source / `ticket_check` mismatch) -> `offers` sin `price`/`priceCurrency` (o sin `offers` si no hay enlace).
  3. Agotado: Lagwagon Madrid 2027-02-20 de `data/` -> `availability: https://schema.org/SoldOut`.
  Además: offset horario +01:00 en invierno y +02:00 en verano (p. ej. 2027-02-05 y 2027-07-10), `doorTime` solo con `doors`, `startDate` solo fecha sin hora, `Cancelled`/`Postponed` sin offers, `location.address.@type === "PostalAddress"`, `performer.@type === "MusicGroup"`, no se puede cerrar `</script>` con datos maliciosos. Comprobación estructural de campos obligatorios de Google (name, startDate, location).
- `worker.test.js` / `seo.test.js`: `/conciertos/<slug>` devuelve HTML con `<script type="application/ld+json">` parseable, canonical y title; slug desconocido -> 200 + noindex sin JSON-LD; sitemap incluye `/conciertos/...` con `lastmod = checked_on` y excluye pasados; `GET /api/concerts/:slug` 200/404/304.
- `router.test.js`: `/conciertos/x` -> `{name:"concert"}`; slug mal codificado -> notfound.
- `render.test.js`: la tarjeta tiene el enlace a la ficha; `i18n.test.js`: claves es/en sincronizadas.
- `npm test` + `python3 -m pytest -q` completos en verde.

## Datos reales de internet
No hacen falta. Todo sale de `data/` existente (el investigador no interviene).

## Riesgos / dudas
- Sin calle en `PostalAddress`: Google puede avisar de recomendado (no error). Mejora futura: campo `address` por sala.
- `validFrom` sin dato fuente: se omite hasta existir `on_sale_from` (no se inventa).
- El slug cambia si se corrige venue/city; sin redirecciones (futuro: campo `slug_aliases`).
- Las SPA sin i18n por ruta: metas/JSON-LD solo en español; hreflang no aplica.
- El JSON-LD se calcula con «hoy» de Madrid para la frescura del precio: cuidar caché (s-maxage 600 ya existente; usar la misma política en HTML con `must-revalidate`).
- Rutas nuevas deben añadirse a `run_worker_first` o el SPA no pasa por el Worker.
