# Plan BOLO-186: calendario de ventas suscribible

## Objetivo
Servir `/ical/entradas.ics` (fases de venta de todos los conciertos futuros, filtros `?city=`/`?g=`) y verificar/completar que los feeds de favoritos y de grupo traen esas fases con el formato del ticket, con botón de suscripción en `/entradas` y en la franja.

## Estado actual (ya existe)
- `worker/ical.js` `buildFeed` ya añade `reminderEvents` (fases de `reminderMilestones` -> `saleState.nextSteps`; UID `{slug}-{id}@bolometro`; VALARM; «vuelven a salir» desde `history`) en `/ical/bands/:slug.ics` y `/ical/favorites.ics`. Hay que ajustar, no rehacer.
- Diferencias con el ticket: título (`remindTitle*` en es.json: «Preventa: X en Y», debe ser «Entradas: Grupo, Ciudad (preventa)»); alarmas `ALARMS` en `web/src/reminders.js` (`-P1D`, `-PT15M`; debe ser el día antes a las 20:00 y 15 min); sin SEQUENCE ni STATUS:CANCELLED en eventos de venta; URL puede ser de venta no oficial.
- `web/src/shared/ical.js` solo tiene `bandFeedUrl`/`favoritesFeedUrl`; `web/src/subscribe.js` pinta webcal + copiar.

## Pasos
1. Parte común en `worker/ical.js`: nueva `saleEvents(entry, now, origin)` que sustituye a `reminderEvents`. Sin tocar `reminders.js` (lo usa el botón «Avísame»; sus alarmas y títulos no cambian). Reutiliza `reminderMilestones` (solo vía `saleState`). Para el título añade claves nuevas en es.json (`feedSaleTitleRegistration|RegistrationEnd|Presale|OnSale|BackOnSale`: «Entradas: {{artist}}, {{city}} (preventa)», etc.). Inscripción a preventa y cierre de inscripción: comprobar si `nextSteps` de `saleState` da el cierre como paso; si no, derivarlo del campo que lea saleState (`registration_closes`/equivalente) sin leer `sale` en crudo fuera de `saleState`.
2. Alarmas del feed: `TRIGGER;VALUE=DATE-TIME` no sirve (relativo a hora local fija). Calcular en UTC el día anterior a las 20:00 Madrid con `madridToUtcMs` y emitir `TRIGGER;VALUE=DATE-TIME:YYYYMMDDTHHMMSSZ`, más `-PT15M`. Si la fase es antes de las 20:00 el día anterior sigue valiendo (queda el día antes). Función local en `worker/ical.js`; no modifica `ics.js`.
3. URL del evento: solo el canal oficial: `m.url` si es https y no de reventa ni afiliado (`unwrap_affiliate` ya limpia datos; filtrar además canal de tipo reventa en `sale.channels`); si no, la ficha `/conciertos/slug`. Descripción: canales oficiales (`sale.channels` oficiales: nombre + dominio) y «Máx. N por persona» (`limitText`).
4. SEQUENCE y cancelación: `SEQUENCE` = nº de entradas de `history` + hash estable de `at` (p. ej. `epochMin(at) % 1000` no; mejor SEQUENCE = `history.length` y UID que incluye `id`). Si el concierto está `cancelled`/`postponed`, emitir sus fases con `STATUS:CANCELLED` durante `KEEP_PAST_DAYS`; las fases ya pasadas del concierto futuro simplemente desaparecen (no se cancelan, son pasado). Para cambio de fase, dejar `DTSTART` nuevo con mismo UID y SEQUENCE incrementado vía `history` (documentar la limitación en `data/README.md`).
5. Nuevo feed en `worker/index.js` `icalFeed`: rama `url.pathname === "/ical/entradas.ics"`; filtra `listAllConcerts()` a futuros, por `?city=` (mismo criterio `area ?? city` que `/api/concerts`) y `?g=` (`parseIds`; vacío = todos; 400 si inválido). Genera con `buildFeed({ name: "Bolómetro: calendario de ventas", salesOnly: true })`: opción nueva que omite el VEVENT del concierto y solo emite `saleEvents`. Sin datos de venta: VCALENDAR válido y vacío. Misma cabecera ETag/304 y `ICAL_CACHE_CONTROL`. `/ical/` ya está en `Disallow`.
6. Front sin subir CSS: en `web/src/shared/ical.js` añadir `salesFeedUrl({city, slugs, https})`. En `web/src/subscribe.js` añadir `renderSalesSubscribe({ city })`: reutiliza clases existentes `.subscribe`/`.subscribe-link`/`.subscribe-copy`; enlace `webcal://` («Suscribirme al calendario de ventas») y enlace Google `https://calendar.google.com/calendar/r?cid=<webcal url codificado>`; `<select>` de ciudad con las clases de filtro ya existentes (ciudades de las filas visibles, «Todas»). Textos nuevos `salesSubscribe*` en es.json y en.json. Montarlo en `web/src/tickets-view.js` y bajo la franja `ticket-strip-view.js` (portada). Sin `innerHTML`, sin estilos nuevos; si hiciera falta CSS, reutilizar tokens y comprobar `npm run size` (no tocar umbrales).
7. Documentar en `data/README.md` y `docs/openapi.yaml` (`/ical/entradas.ics`) y en la línea de feeds de CLAUDE.md solo si el orquestador lo pide.

## Tests
- `tests-js/ical.test.js`: fixture con inscripción + preventa + venta general => 3 VEVENT de venta con 2 VALARM cada uno (alarma 20:00 del día anterior en UTC correcta en CET y CEST), título «Entradas: Grupo, Ciudad (preventa)», TZID, UID estable entre dos llamadas, URL oficial (reventa y afiliado excluidos), `STATUS:CANCELLED` en concierto cancelado, SEQUENCE; sin datos de venta => VCALENDAR válido sin VEVENT; líneas <=75 octetos.
- `tests-js/worker-ical.test.js`: `/ical/entradas.ics` 200 con `text/calendar`, ETag y 304 con `If-None-Match`, `?city=` y `?g=` filtran, `?g=` inválido 400, HEAD, 405 en POST; favorites y bands incluyen eventos de venta.
- `tests-js/ical-front.test.js`: `salesFeedUrl` (webcal/https, `g` recortado a 100), `renderSalesSubscribe` (enlaces webcal y Google `cid=`, cambio de ciudad actualiza hrefs, selector con etiqueta accesible).
- e2e: nuevo `e2e/sales-subscribe.spec.js` móvil (375 px): el botón es visible en `/entradas`, 48 px de alto mínimo, sin desbordar, cambia el href al elegir ciudad (sin ejecutar si no hay navegador; indicarlo).
- `npm test`, `npm run check`, `npm run size` y `python3 -m pytest -q` en verde (Python no cambia; el feed lee `data/*.json` ya validado).

## Datos reales
No hacen falta; fixtures sintéticos.

## Riesgos y dudas
- `reminders.js` no emite «cierre de inscripción» ni se sabe si `saleState.nextSteps` lo trae: confirmar en el paso 1 (si no, añadirlo en `sale-state.ts` con test, es la única fuente).
- Alarma absoluta `TRIGGER;VALUE=DATE-TIME`: Google Calendar suscrito ignora los VALARM; Apple/Outlook los respetan. Sin verificar en clientes reales.
- Cambio de fase con mismo UID depende de que el cliente refresque (12 h); SEQUENCE por `history` es una aproximación.
- Presupuesto CSS gzip (~15,2 de 15,36 KB): el selector y el botón deben reutilizar clases; no subir umbrales.
- Feed global sin `?g=` puede ser grande: limitar a próximos 12 meses y comprobar tamaño.
