# Plan BOLO-84: «Hora por confirmar» en conciertos cuya ticketera publica la hora

## Objetivo
Que el monitor de entradas lea hora de inicio y apertura de puertas en la misma pasada que el precio (también de Universe y HFMN Crew), y que el front, si solo se conoce `doors`, muestre solo «Puertas 19:30» sin «Hora por confirmar».

## Hallazgos
- `src/ticketing.py::_from_json_ld` ya lee `startDate` (-> `time`) y `doorTime` (-> `doors`), pero `apply_verification` solo rellena `time`; **`doors` nunca se escribe en el concierto**. Tampoco hay lectura del texto visible para la hora (solo hay `_selector_text` para precio en HFMN).
- `ticket_monitor.py` (`--write`) delega en `apply_verification`; basta ampliarlo y el informe de cobertura.
- Front: `web/src/view.js` `when()` y `timeInfo()` (líneas ~18-34) añaden `timeTbc` siempre que `!c.time`, aunque haya `doors`. Las claves `timeTbc`/`doors` están en `web/src/locales/{es,en}.json` (no hace falta cambiarlas). `ics.js` ya trata `doors` aparte.
- Estado actual de `data/bands/`: en `ginebras.json` Barcelona, Sevilla, Santiago y en `talco.json` Santiago 12/03 ya tienen hora (el ticket es anterior a esos cambios). Siguen con `time: null`: Ginebras Pamplona 19/02, Bilbao 20/02, Zaragoza 26/02, Murcia 23/04 (doors null) y Madrid 04/03 y 05/03 (doors 19:30, time null); Talco Madrid 27/02 y Zaragoza 22/04 (fuera del ticket, revisar).

## Pasos (tests primero)
1. Tests Python en `tests/test_ticketing_extractors.py` (y `tests/test_ticket_monitor.py` si existe; si no, en el mismo archivo), con fixtures sintéticos nuevos en `tests/fixtures/ticketing/`:
   - JSON-LD con `startDate` con hora y `doorTime`: `apply_verification` rellena `time` y `doors` si faltan.
   - Nunca sobrescribe `time`/`doors` existentes.
   - No rellena nada si el veredicto es `mismatch`/`unverifiable`/`broken`.
   - JSON-LD solo con `doorTime` (sin hora de inicio): rellena `doors`, deja `time` en null.
   - Fixture estilo Universe (hora solo en texto visible, p. ej. «Puertas 19:30» / «Inicio 21:00») y estilo HFMN ficha («Puertas 20:00 / Inicio 21:00»): `extract` devuelve `time` y `doors`. Solo texto sintético; no inventar el formato real sin poder verlo (ver riesgos).
   - `startDate` a medianoche `T00:00:00` o sin hora: no debe tomarse como hora real (decidir y testear: ignorar `00:00`).
   - El informe del monitor sigue contando `withTime` y se añade, p. ej., `doorsOnly`.
2. Implementar en `src/ticketing.py`: en `apply_verification` rellenar `doors` si falta (misma regla que `time`); añadir `_times_from_text(text)` con regex para «puertas/doors HH:MM» e «inicio/comienzo/show/start HH:MM», usado como respaldo en `extract` cuando el JSON-LD no trae hora/puertas (todos los proveedores, no solo HFMN). Validar `doors <= time` si ambos están; si no, descartar `doors` y añadir warning.
3. `src/ticket_monitor.py`: `--write` ya persiste lo que devuelva `apply_verification`; añadir a la cobertura/`pending` los conciertos con `doors` y sin `time`. Actualizar la sección de `data/README.md` y la entrada BOLO-85/102 de CLAUDE.md si cambia el comportamiento.
4. Tests JS primero en `tests-js/view.test.js` (y `render.test.js`):
   - `time: null, doors: "19:30"` -> «Puertas 19:30», sin «Hora por confirmar» (ES y EN), en `when()` y en `timeInfo()`, y en la tarjeta renderizada.
   - `time` y `doors` -> «21:00 · Puertas 19:30» (sin cambios).
   - Sin `time` ni `doors` -> «Hora por confirmar» (sin cambios).
   - Revisar los tests existentes que esperan «Puertas X · Hora por confirmar» y actualizarlos.
5. Implementar en `web/src/view.js`: `if (!c.time && !c.doors) parts.push(t("timeTbc"))` en `when` y `timeInfo`. Comprobar en `web/src/render.js`/ficha de concierto y `ics.js` que no haya otra ruta que muestre `timeTbc` (el grep solo lo encuentra en `view.js`). `worker/` no necesita cambios (`doors` ya viaja en la API).
6. Datos (`data/bands/ginebras.json`, `talco.json`): ver la sección siguiente. Ejecutar `python3 -m pytest -q`, `npm test`, y `python3 -m src.ticket_monitor --offline` si hay páginas guardadas.

## Datos reales
- Sin internet (o sin poder abrir Universe/HFMN) NO se puede verificar la hora real de Pamplona, Bilbao, Zaragoza, Murcia, Madrid ni de Talco Madrid/Zaragoza. No se inventan horas. Los valores que da el ticket (Madrid doors 19:30, Talco Santiago 20:00/21:00) ya están en `data/`.
- Si el `investigador` tiene red: abrir la ficha de cada URL de Universe (Pamplona, Bilbao, Zaragoza, Murcia, Madrid x2) y las de HFMN pendientes, y dejar en `data/investigacion-bolo-84.json` una lista por concierto: `{band, date, city, ticket_url, time, doors, evidence ("texto literal visto"), checked_on}`; `time`/`doors` en `HH:MM` o `null` si la página no lo dice. El programador solo copia a `data/bands/*.json` lo que tenga evidencia; el resto queda `null` (el front mostrará «Hora por confirmar» o solo «Puertas»). Alternativa: ejecutar `python3 -m src.ticket_monitor --write` tras el paso 2.
- Universe suele bloquear o pintar en cliente: si el HTML estático no trae la hora, se anota como limitación en `notas/investigacion.md`.

## Tests que lo demuestran
`python3 -m pytest -q` (tests de `apply_verification`/`extract`/monitor con fixtures) y `npm test` (`view.test.js`, `render.test.js`, i18n). Los tests de `tests/test_concerts.py` y `tests-js/concerts.test.js` deben seguir pasando (formato de datos sin cambios).

## Riesgos y dudas
- No se conoce el HTML real de Universe ni de la ficha HFMN: las regex de texto visible son una hipótesis. Hay que mantenerlas conservadoras (falsos positivos darían una hora falsa) y avisar en el informe si no se pudo contrastar.
- Si Universe da `startDate` solo con fecha, `time` seguirá null; entonces solo se completa `doors`.
- Puede haber conciertos con `doors` pero hora de inicio desconocida de forma permanente: el nuevo texto «Puertas 19:30» lo cubre.
- `--write` modifica datos; revisar el diff antes de aceptar.
