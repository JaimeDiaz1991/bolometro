# Plan BOLO-10: añadir concierto al calendario personal (.ics / Google Calendar)

## Objetivo
Cada concierto de la lista muestra «Añadir al calendario»: descarga de un `.ics` válido (RFC 5545) generado en el front sin librerías, y un enlace a Google Calendar, ambos en Europe/Madrid.

## Estado actual (hallazgos)
- `web/src/render.js` `concertItem(c)` crea el `<li class="concert">` con `el()`/`externalLink()` (sin innerHTML); el enlace «Entradas» se añade a `.details`.
- `web/src/view.js` `toViewModel(data, locale, today)` expone: date, time (`"HH:MM"|null`), city, venue, ticketUrl (solo https). NO expone `doors` ni el artista. Los datos (`data/*.json`) tienen `date`, `time?`, `doors?`, `city`, `venue`, `ticket_url?`; el Worker ya devuelve `artist` (worker/concerts.js:46).
- Código en inglés (hay `tests-js/english-code.test.js`), textos en `web/src/locales/{es,en}.json`.

## Pasos
1. `web/src/ics.js` (puro, sin DOM, sin librerías) con:
   - `buildIcs(concert, { artist, now, uid })` -> string con CRLF: `BEGIN:VCALENDAR`, `VERSION:2.0`, `PRODID`, `CALSCALE:GREGORIAN`, `BEGIN:VTIMEZONE` de Europe/Madrid (reglas CET/CEST: `BYMONTH=3;BYDAY=-1SU` y `BYMONTH=10;BYDAY=-1SU`), un `VEVENT`, `END:VCALENDAR`.
   - VEVENT: `UID` estable (`<date>-<slug ciudad>-<slug artista>@bolometro`), `DTSTAMP` UTC, `SUMMARY` (`Artista – Ciudad` o `Artista en Sala`), `LOCATION` (`Sala, Ciudad`), `DESCRIPTION` (puertas si hay, enlace a entradas), `URL` (entradas, si hay).
   - Con hora: `DTSTART;TZID=Europe/Madrid:YYYYMMDDTHHMMSS`, `DTEND` = inicio + 2 h (constante `DEFAULT_DURATION_HOURS`; cruzar medianoche correcto). Sin hora: todo el día `DTSTART;VALUE=DATE:YYYYMMDD` y `DTEND;VALUE=DATE` = día siguiente (exclusivo; cuidar fin de mes/año).
   - Escape de texto (`\\`, `;`, `,`, saltos de línea -> `\n`) y plegado de líneas a 75 octetos (UTF-8, sin cortar caracteres), con continuación `CRLF + espacio`.
   - `googleCalendarUrl(concert, { artist })` -> `https://calendar.google.com/calendar/render?action=TEMPLATE&text=..&dates=..&ctz=Europe/Madrid&location=..&details=..` con `URLSearchParams`; todo el día: `dates=YYYYMMDD/YYYYMMDD+1`; con hora: `YYYYMMDDTHHMMSS/…` local con `ctz`.
   - `icsFilename(concert, artist)` -> p. ej. `itaca-band-burgos-2027-02-05.ics` (slug ASCII).
   - Validar entradas: fecha `YYYY-MM-DD`, hora `HH:MM`; si la fecha no es válida lanzar error (o devolver null) y no pintar botón.
2. `view.js`: añadir al view model `doors` (`c.doors ?? null`) y `artist` (nivel raíz: `data.artist ?? ""`), copiando a cada concierto lo necesario (`time` ya está). Solo URLs https para ticketUrl (ya hecho).
3. `render.js` `concertItem`: añadir bloque `.calendar-actions` en `.details` con (a) `<button type="button" class="add-to-calendar">` que construye un `Blob` `text/calendar;charset=utf-8`, `URL.createObjectURL`, `<a download>` temporal, click y `revokeObjectURL`; (b) `<a>` «Google Calendar» (`externalLink`, rel noopener noreferrer, target _blank). Todo con `el()`/`textContent`, sin innerHTML ni `<script>` inline. Extraer la descarga a una función `downloadFile(name, text)` inyectable/mockeable.
4. i18n: claves nuevas en `es.json` y `en.json` (`addToCalendar`: «Añadir al calendario»/«Add to calendar», `downloadIcs`, `googleCalendar`: «Google Calendar», y `aria-label` con ciudad/fecha para distinguir los botones repetidos). Los textos del evento (.ics) en el idioma activo (`t(..., {lng})`) solo para la etiqueta «Puertas».
5. `styles.css`: estilo discreto de `.calendar-actions` (flex, wrap, foco visible, tamaño táctil), coherente con `.tickets`.
6. Revisar que el detalle del calendario mensual (`calendar-render.js` `detailItem`) no necesita el botón (fuera de alcance, mencionar en notas si se decide lo contrario) y que el repintado por cambio de idioma/filtros mantiene los botones.
7. Ejecutar `npm test`, `python3 -m pytest -q`, `npm run build`. No tocar `VERSION`.

## Tests (vitest, `tests-js/`)
- `ics.test.js` (generador):
  - concierto con hora y puertas: contiene `DTSTART;TZID=Europe/Madrid:20270205T210000`, `DTEND` +2 h, `VTIMEZONE` Europe/Madrid, `SUMMARY`, `LOCATION`, `URL`, descripción con puertas.
  - sin hora: `DTSTART;VALUE=DATE:`/`DTEND;VALUE=DATE:` día siguiente; casos 2027-02-28->03-01, 2027-12-31->2028-01-01, 2028-02-28 (bisiesto)->02-29.
  - hora 23:30 -> DTEND al día siguiente 01:30.
  - todas las líneas terminan en CRLF, empiezan por BEGIN:VCALENDAR / acaban en END:VCALENDAR, BEGIN/END balanceados, ninguna línea >75 octetos (con acentos y texto largo), `DTSTAMP` formato UTC `...Z`.
  - escape de `,` `;` `\` y saltos de línea en venue/ciudad; sin ticketUrl no hay `URL`; fecha/hora inválidas -> error.
  - cambio de hora (marzo/octubre): con TZID y VTIMEZONE el valor local se conserva (no hay conversión a UTC).
  - `googleCalendarUrl`: host/ruta, `ctz=Europe/Madrid`, `dates` con hora y todo el día, parámetros codificados, ticket en `details`.
  - `icsFilename`: slug sin acentos ni espacios.
- `render.test.js` / nuevo `add-to-calendar-render.test.js` (happy-dom): cada `li.concert` tiene botón y enlace Google (https, `noopener`); pulsar el botón llama a la descarga con nombre `.ics` y contenido `BEGIN:VCALENDAR` (mock de `URL.createObjectURL` / función de descarga); un nombre de sala con `<img onerror>` no crea elementos (texto plano); textos cambian es/en.
- `view.test.js`: el view model incluye `doors` y `artist`.
- `i18n.test.js` / test existente de paridad de claves: es y en con las mismas claves; `english-code.test.js` sigue verde.

## Datos de internet
No hacen falta; se usa `data/concerts-itaca-band.json` tal cual.

## Riesgos / dudas
- Duración del evento desconocida: se asume 2 h (constante documentada); alternativa 3 h. No hay hora de fin en los datos.
- Todo el día cuando no hay hora (`timePending`): es lo pedido; la hora de puertas sin hora de inicio solo va en la descripción.
- Compatibilidad: Apple/Outlook/Google importan VTIMEZONE sin problemas; en iOS Safari la descarga con `blob:` puede abrir el diálogo de calendario (aceptable). Si `download` no funciona, el enlace Google es la alternativa.
- `UID` estable permite que reimportar no duplique el evento.
- Texto del evento: usar el idioma activo o fijo? Propuesta: idioma activo solo para «Puertas»; el resto son datos.
- El ticket pide «sin librerías»: no usar `ics`/`ical-generator`; Intl solo si hiciera falta (no se necesita: la hora local se escribe directamente).
