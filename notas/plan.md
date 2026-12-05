# Plan BOLO-77: feed iCal suscribible por grupo y por favoritos (talla M, MVP)

## Objetivo
Servir calendarios vivos `/ical/bands/:slug.ics` y `/ical/favorites.ics?g=a,b` (UID estable por concierto, cancelaciones como `STATUS:CANCELLED`) y ofrecer «Suscribirse al calendario» en la página de grupo y en `/favorites`.

## Pasos
1. `worker/ical.js` (puro, sin dependencias, mismo estilo que `web/src/ics.js`; copiar la lógica de fecha/hora/duración/escape/fold en vez de importar del front, o extraerla a `web/src/shared/` si es trivial):
   `buildFeed({ name, concerts:[{band, concert, slug}], now, origin })` -> VCALENDAR (`PRODID`, `X-WR-CALNAME`, `REFRESH-INTERVAL;VALUE=DURATION:PT12H`, `X-PUBLISHED-TTL:PT12H`), CRLF, líneas plegadas a 75 octetos.
   - `UID:<concertSlug>@bolometro` (usa `worker/concert-slug.js`; estable aunque cambie la hora). `DTSTAMP` = `checked_on` (determinista, para que el ETag no cambie cada petición), `SEQUENCE` = nº de entradas de `history` si existe. `URL` = ficha `/conciertos/:slug`.
   - Hora desconocida -> evento de día completo (`VALUE=DATE`); si no, hora local Europe/Madrid con `DTSTART;TZID=Europe/Madrid` y bloque `VTIMEZONE` mínimo (o UTC calculado; decidir y documentar).
   - `status: cancelled` -> `STATUS:CANCELLED` y se mantiene en el feed (no se omite); `postponed`/`venue_changed`/`confirmed` -> `STATUS:TENTATIVE`/`CONFIRMED` según corresponda; el cambio de sala va en `LOCATION` y `DESCRIPTION`.
   - Incluir los conciertos pasados recientes (últimos 30 días) para que las cancelaciones lleguen al cliente; omitir los más antiguos.
2. Repositorio: usar `getBand`/`listAllConcerts`/`getBands` existentes; sin cambios salvo que falte un método.
3. Rutas en `worker/index.js` (antes de la delegación en assets; `run_worker_first` ya es `/*`, sin tocar `wrangler.jsonc` salvo el comentario):
   - `/ical/bands/:slug.ics` (slug desconocido o inválido: 404 sin cachear).
   - `/ical/favorites.ics?g=a,b`: reutilizar la validación de `bandIds` (máx. 100, slugs válidos; vacío o inválido: 400; desconocidos se ignoran, si ninguno existe 404).
   - Solo GET/HEAD (405 el resto). `Content-Type: text/calendar; charset=utf-8`, `Content-Disposition: inline; filename=...`, ETag/304 y `s-maxage`+`stale-while-revalidate` desde `worker/cache-control.js` (nueva constante `ICAL` con TTL corto, p. ej. 1 h). Errores sin caché.
   - `/ical/*` fuera de `/en`; `robots.txt`: `Disallow: /ical/` (no indexar); fuera del sitemap. Revisar `seo.js` por si rutas desconocidas caen en 404 HTML.
4. Front:
   - `web/src/shared/ical.js` (o en `site.js`): `bandFeedUrl(slug)`, `favoritesFeedUrl(slugs)` con origen `SITE_ORIGIN` y esquema `webcal://` para el botón principal más enlace «copiar URL https».
   - `render.js` (`renderBandCard`) y `favorites-view.js`: botón/enlace «Suscribirse al calendario» (sin innerHTML, sin inline). En favoritos, deshabilitado/oculto sin favoritos; la URL se recalcula al cambiar los favoritos. Máx. 100 slugs: recortar y avisar.
   - Textos en `web/src/locales/{es,en}.json` (etiqueta, nombre accesible con el nombre del grupo, «copiar enlace», aviso de privacidad: los slugs viajan en la URL a nuestro Worker; sin analítica de slugs, ver `analytics.js`).
5. Docs: `docs/openapi.yaml` (dos paths con `text/calendar`, 304/400/404), sección en `data/README.md` o `docs/` (UID, semántica de cancelación, refresco), línea en `CLAUDE.md` Estructura (BOLO-77).

## Tests
- `tests-js/ical.test.js`: estructura VCALENDAR, CRLF y plegado, escape de `,;\n`, UID estable ante cambio de hora, `STATUS:CANCELLED`, día completo sin hora, `SEQUENCE` con history, salida determinista (mismo input = mismo texto), sin concierto -> calendario válido vacío.
- `tests-js/worker-ical.test.js`: 200 con cabeceras (`text/calendar`, ETag, cache-control), 304 con `If-None-Match`, 404 slug desconocido, 400 `g` vacío/inválido/>100, favoritos con mezcla de conocidos y desconocidos, HEAD, 405 con POST, `robots.txt` con `Disallow: /ical/`.
- Front: tests de render del botón en grupo y `/favorites` (URL `webcal://` correcta, estado sin favoritos, ES/EN) y que `no-unsafe-dom.test.js` y los tests de a11y de favoritos siguen en verde.
- Ejecutar `npm run check` y `python3 -m pytest -q` (no se tocan datos).

## Datos de internet
No hacen falta; el feed se genera de `data/*.json` ya validado. Sin investigador.

## Riesgos y dudas
- Zona horaria: VTIMEZONE vs UTC; los clientes (Apple/Google) tratan distinto `TZID` sin VTIMEZONE. Decisión propuesta: incluir VTIMEZONE Europe/Madrid fijo (reglas UE).
- Google Calendar refresca los feeds suscritos cada 8-24 h aunque se pida menos; documentar la limitación.
- Privacidad: `/ical/favorites.ics?g=` envía slugs al servidor (mismo patrón que `/api/bands?ids=`); informar en `/privacidad` y en `docs/favoritos-decisiones.md`; URL larga con 100 slugs (~2 KB, aceptable).
- Un concierto que desaparece de los datos (borrado) no se marca como cancelado en el feed; convención: cancelar siempre con `status`, no borrar.
- `webcal://` no funciona en todos los navegadores de escritorio; por eso el enlace «copiar URL».
- Sin verificar en cliente real (Apple/Google/Outlook): checklist manual en docs; validar con un parser (`ical.js`/`node-ical` solo como devDependency, solo si ya existe alguna; si no, validación manual de estructura en tests).
