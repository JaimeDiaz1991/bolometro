# Plan BOLO-8: jerarquía visual del concierto

## Objetivo
Que cada concierto de la lista muestre un bloque de fecha destacado (día grande, mes abreviado, día de la semana), ciudad y recinto como texto principal, y que el primer concierto futuro lleve la etiqueta «Próximo» y, si falta menos de 30 días, «Faltan N días».

## Estado actual (explorado)
- `web/src/view.js`: `toViewModel(data, locale)` genera `when` (texto único "fecha · hora · puertas · por confirmar").
- `web/src/render.js`: `concertItem` pinta `<li.concert><time datetime>{when}</time><span.place><strong>city</strong> · venue</span>[a.tickets]`.
- `web/src/format.js`: `formatDate` (Intl, UTC). Locales en `web/src/locales/{es,en}.json`. CSS en `web/src/styles.css` (`.concert`, `.concert time`, `.time-pending`).
- Tests que dependen del markup actual: `tests-js/render.test.js` (líneas 41, 42, 61: `.place strong`, `.place` = "Bilbao · Stage Live"), `tests-js/language-switcher.test.js:112` (`.place` = "Bilbao · <b>Live</b>"), `tests-js/view.test.js` (`when` con hora/puertas/por confirmar). Conviene mantener `.place`, `.place strong` y `when` para no romperlos.

## Pasos
1. `format.js`: añadir `formatDateParts(iso, locale)` -> `{ day, month, weekday }` (Intl en UTC; day numérico, month "short", weekday "short"; sin año). Mantener `formatDate`.
2. `format.js` (o `view.js`): añadir `daysUntil(iso, today)` puro (diferencia de días entre cadenas ISO usando UTC) y `todayMadrid()` (Intl `en-CA` con `timeZone: "Europe/Madrid"` -> "YYYY-MM-DD"), coherente con el worker.
3. `view.js`: `toViewModel(data, locale, today = todayMadrid())`. Cada concierto añade `dateParts` ({day, month, weekday}), y `when` pasa a contener solo hora/puertas/por confirmar (cuidado: los tests de view actuales esperan fecha al inicio con ` · `; actualizarlos, o mantener `when` y añadir `timeInfo` aparte; decisión: añadir `timeInfo` nuevo y conservar `when` sin cambios para no romper tests y el calendario). Marcar `isNext` solo en el primer concierto con fecha >= hoy (los datos ya vienen ordenados; no asumir: elegir el de fecha mínima >= hoy) y `daysLeft` (número) si `isNext` y 0 <= días < 30; si no, `null`.
4. `locales/es.json` y `en.json`: claves `next` ("Próximo"/"Next") y `daysLeft_one/_other` ("Falta {{count}} día"/"Faltan {{count}} días"; en: "{{count}} day left"/"{{count}} days left"), y `today` ("Hoy"/"Today") para días = 0. El ticket pide «Faltan N días»; con 1 usar singular «Falta 1 día». Texto en el view model resuelto con `t(..., { lng: locale })` como ya se hace con `doors`.
5. `render.js` `concertItem`: estructura nueva, sin innerHTML:
   - `<li.concert [.next]>` con `<time class="date-block" datetime=date>` que contiene `span.day`, `span.month`, `span.weekday` (el `datetime` se mantiene; añadir `aria-label`/texto accesible con la fecha completa vía `formatDate`, p. ej. `<span class="visually-hidden">` o `aria-label` en el `time`).
   - `div.details` con `span.place` (`strong` ciudad + ` · recinto`, igual que ahora), `span.time-info` (hora, puertas, «Hora por confirmar» con clase `time-pending`) y, si `isNext`, `span.badge` «Próximo» y, si `daysLeft != null`, `span.countdown` «Faltan N días».
   - Enlace `a.tickets` como ahora.
   - Evitar `time` anidado duplicado: si la hora va en otro `<time>`, no usar datetime sin formato válido; usar `<span>` para el texto de hora.
6. `styles.css`: bloque de fecha (ancho fijo, día en tamaño grande, mes en mayúsculas, weekday pequeño), ciudad más grande, `.concert.next` con borde/fondo de acento, `.badge` con texto (no solo color), compatible con modo oscuro (`prefers-color-scheme` ya usado), regla `.visually-hidden` si se usa. Adaptar `.concert time { font-weight }` y `.time-pending`. Respetar el comentario sobre `display:flex` y `hidden`.
7. Tests (ver abajo) y ejecutar `npm test` y `npm run build`.
8. Comprobar que `tests-js/english-code.test.js` pasa (identificadores y comentarios en inglés en el código nuevo).

## Tests (vitest / happy-dom)
- `tests-js/format.test.js`: `formatDateParts` en es y en (día "15", mes "ene"/"Jan", weekday), sin desfase por zona horaria; `daysUntil` (0, 1, 29, 30, cruce de mes/año); `todayMadrid` con fecha fija simulada (`vi.setSystemTime`) cerca de medianoche UTC.
- `tests-js/view.test.js`: con `today` inyectado: solo el primer concierto futuro tiene `isNext`; los pasados no; `daysLeft` presente a 29 días, `null` a 30 y a más; hoy = 0; sin conciertos futuros -> ninguno `isNext`; lista desordenada elige la fecha mínima futura; idioma en/es de los textos; `when`/`timeInfo` siguen cubriendo hora, puertas y por confirmar.
- `tests-js/render.test.js`: `time[datetime]` con la fecha ISO en cada concierto, bloque con `.day`/`.month`/`.weekday`; `.place strong` sigue siendo la ciudad; solo el primero tiene `.next` y la etiqueta «Próximo»; «Faltan N días» presente/ausente según `daysLeft`; datos con `<script>`/HTML se insertan como texto (sin elementos nuevos); enlace de entradas intacto; `.time-pending` con «Hora por confirmar».
- `tests-js/language-switcher.test.js`: al cambiar a inglés se traducen «Next» y «N days left» sin llamar a la API de nuevo.
- Los tests existentes (render, view, language-switcher, calendar-render) deben seguir pasando.

## Datos de internet
No hacen falta; no interviene el `investigador`. Los datos de `data/` no cambian.

## Riesgos y dudas
- «Hoy»: usar Europe/Madrid (como el worker) y no la zona del navegador; los tests deben inyectar `today` para no depender del reloj.
- «Primer concierto»: se interpreta como el primer concierto futuro o de hoy; el worker ya filtra los pasados, pero la vista no debe asumirlo.
- Pluralización de i18next: `_one/_other` ya se usa en el proyecto; comprobar que en es el 1 usa singular.
- `calendar-render.js` también pinta ciudad/recinto; no se toca (fuera de alcance), pero revisar que no reutilice clases que cambien.
- Accesibilidad: el bloque visual partido en día/mes/semana puede leerse mal con lector de pantalla; por eso se da una etiqueta accesible con la fecha completa y se mantiene `datetime`. Contraste de la etiqueta en modo claro y oscuro.
- Es una decisión de diseño si la hora va junto a la fecha o bajo la ciudad; el plan la sitúa en los detalles.
- No cambiar `VERSION` (lo hace el despachador).
