# Plan BOLO-62: completar hora, precio y entradas

## Objetivo
Subir la cobertura de hora, precio y enlace de entradas de los conciertos (hoy 20/28 sin hora ni precio y 8 sin `ticket_url`) usando solo fuentes oficiales, y hacerla medible y vigilada de forma periódica.

## Reglas
- No inventar datos: solo lo publicado en la venta oficial o la web oficial, con enlace. Si no se publica, se deja vacío (`time: null`, sin `price`, sin `ticket_url`).
- Repo público: sin correos ni datos personales. No tocar `VERSION`. Sin push a `main` desde automatismos.
- Sin `status` (ningún concierto lo usa): no se introduce.

## A. Investigador (datos en `data/bands/*.json`)
Grupos afectados: `ginebras`, `lagwagon`, `talco` (hora y precio), más los 8 sin `ticket_url` (Ginebras en Santiago, Barcelona, Sevilla, Málaga y La Zubia; Itaca Band en Viña Rock; resto por identificar).
1. Inventario inicial en `notas/investigacion.md`: tabla por concierto (slug, fecha, ciudad, falta hora/precio/entradas). Recuento de partida contra el ticket.
2. Por cada concierto, buscar en la ticketera oficial (universe.com, hfmncrew, ticketvip, bringthenoise, web oficial del grupo o la sala) y completar:
   - `time` (HH:MM, hora de inicio del concierto, no de apertura de puertas salvo que sea la única; anotarlo en `notes` si hay dudas, máx. 200).
   - `ticket_url` (https, de la ticketera oficial).
   - `price` según `data/README.md`: `min`, `max`, `currency: "EUR"`, `fees_included`, `door_min`, `fees` si se publican, `source` (URL https) y `checked_on` (fecha real de hoy).
3. Dos fuentes por concierto cuando existan (regla de `docs/plantilla-alta-grupo.md`); si solo hay una, decirlo en `notas/investigacion.md`.
4. Si la fuente no publica hora o precio, o el concierto no tiene venta aún, dejarlo como está y anotar el motivo (p. ej. «entradas no a la venta») y la fuente consultada.
5. Guardar páginas de ticketera como fixtures offline solo si se necesitan para probar el monitor, ya sintetizadas y sin datos personales, en `tests/fixtures/ticketing/` (el programador decide si hacen falta).
6. Validar con `python3 -m pytest -q` (valida `data/*.json`) y ejecutar `python3 -m src.ticket_monitor --online --report notas/monitor-entradas.md` (manual, respetando robots.txt y pausas); no usar `--write` sin revisar el diff.
7. Entregable: JSON actualizado, `notas/investigacion.md` con fuente y fecha por dato y recuento final (conciertos con hora, precio y entradas).

## B. Programador (código y tests)
1. Cobertura de datos (Python), nuevo `src/coverage.py` (puro, solo stdlib):
   - `compute_coverage(bands, today)` sobre conciertos futuros: total, `with_time`, `with_price` (precio vigente según `is_price_fresh`), `with_tickets` (`ticket_url` y `ticket_check` distinto de `broken`/`mismatch`), `complete` (las tres) y porcentajes.
   - Tests: `tests/test_coverage.py` (casos vacío, parcial, precio caducado, `broken`). 
2. Monitor (`src/ticket_monitor.py`): añadir al informe `coverage` (usando el módulo anterior) y una lista de «campos por confirmar» (concierto, campo que falta); `render_text` lo muestra. Añadir también conciertos sin `ticket_url` al recuento (hoy `run` los salta). Tests en `tests/test_ticketing_monitor.py`: informe con cobertura y pendientes; los existentes siguen verdes.
3. Recomprobación periódica: `.github/workflows/recomprobar-entradas.yml` con `schedule` semanal + `workflow_dispatch`, permisos `contents: read` e `issues: write`, Python 3.12, ejecuta `python3 -m src.ticket_monitor --online --report notas/monitor-entradas.md` (sin `--write`, sin commit, sin push) y publica el informe como artefacto y como issue de GitHub (crear o actualizar una issue «Informe de entradas» con `gh issue`). Solo informa, no cambia datos. Test: `tests/test_workflows.py` comprueba que el YAML tiene `schedule`, no tiene `git push` y los permisos son mínimos. Documentar el riesgo de términos de uso/robots.txt de las ticketeras (ya recogido en el docstring del monitor).
4. Métrica en `/metrics` (el Worker no ejecuta Python): extender `scripts/build-data-index.mjs`/`worker/repository.js` o calcular en `worker/metrics.js` una función pura `buildCoverage(concerts, today)` con la misma definición que en Python (hora, precio vigente 14 días, entradas no `broken`/`mismatch`). `getMetrics` en `worker/index.js` añade `dataCoverage: { total, withTime, withPrice, withTickets, complete, rates: {...} }` a la respuesta (independiente de los contadores del Durable Object; si falta el binding, hoy devuelve 503: que `dataCoverage` siga disponible requiere decidir el comportamiento, ver riesgos).
   Tests: `tests-js/metrics.test.js` (`buildCoverage`: vacío, parcial, precio caducado, ticket roto) y `tests-js/worker.test.js` o equivalente para `GET /api/metrics`.
5. Panel: `web/src/metrics-view.js` pinta una sección «Cobertura de datos» (cuatro tarjetas: con hora, con precio, con entradas, completos; `x/total (%)`), texto con `textContent`, sin `innerHTML`. Claves nuevas en `web/src/locales/es.json` y `en.json`. Tests en `tests-js/metrics-view.test.js` (con datos y sin ellos) y comprobación axe si el test de panel ya la tiene.
6. Documentación: `docs/openapi.yaml` (campo `dataCoverage` de `/api/metrics`), `docs/analitica-favoritos.md` (sección de cobertura: no es analítica de usuarios, no requiere consentimiento), `data/README.md` (cómo se mide «completo» y cómo se recomprueba) y una línea en `CLAUDE.md` sobre `BOLO-62`.
7. Verificación final: `python3 -m pytest -q`, `npm test` y `npm run build`.

## Tests que demuestran que funciona
- pytest: cobertura (`test_coverage.py`), informe del monitor, validación de `data/*.json` con los datos nuevos, workflow programado sin push.
- vitest: `buildCoverage`, `/api/metrics` con `dataCoverage`, panel `/metrics`, paridad de la definición con Python (mismos casos en ambos).
- Criterio de aceptación de datos: el panel y el informe muestran el nuevo % y todo dato añadido tiene `source`/enlace y `checked_on`.

## Riesgos y dudas
- Puede que parte de los conciertos no tengan hora ni precio publicados todavía: el objetivo es la cobertura máxima publicable, no el 100 %.
- Precio con más de 14 días cuenta como desconocido: la cobertura de precio caerá sola sin recomprobación; el workflow semanal no actualiza datos (solo informa), así que alguien debe aplicar los cambios con un PR.
- `GET /api/metrics` responde 503 sin Durable Object; decidir si `dataCoverage` se devuelve igualmente (propuesta: sí, con `visits` a 0) o se separa en un endpoint propio.
- Scraping en línea: respetar términos de uso y robots.txt de universe.com, hfmncrew y ticketvip; pausas y User-Agent genérico.
- Definición de «con entradas»: con enlace y no `broken`/`mismatch`; confirmar con el orquestador.
