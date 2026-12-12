# Plan BOLO-145: el monitor lee la fecha de venta, las «pocas entradas» y las que vuelven a salir

Objetivo: que `src/ticket_monitor.py` extraiga y persista la disponibilidad real (incluido `limited`), proponga `sale.on_sale_at`, detecte «vuelven a salir», compruebe todos los canales y corra a diario en modo `--only-hot`.

Estado previo: `web/src/shared/sale-state.ts` ya define `LIMITED_STALE_AFTER_DAYS = 3` y lee `check.availability`; `web/src/staleness.js` lo reexporta. `history` ya admite `change: "status"` (`from`/`to` texto 1-100). No hacen falta datos reales: todo con fixtures.

## Pasos

1. `src/ticketing.py` extractor
   - `AVAILABILITIES` añade `"limited"`. `_availability`: `LimitedAvailability` -> `limited` (comprable); `InStock/OnlineOnly/InStoreOnly` -> `on_sale`; `PreOrder/PreSale` -> `not_on_sale_yet`. Orden: si hay `limited` y `on_sale` en distintas ofertas gana `on_sale`.
   - `TicketInfo.on_sale_at: Optional[str]` (`YYYY-MM-DDTHH:MM`, hora local de Madrid, como `sale.on_sale_at`): de `offers.validFrom` o `availabilityStarts`; solo con fecha valida; se descarta si ya paso o si cae despues del concierto (nada inventado).
   - `LIMITED_STALE_AFTER_DAYS = 3` (comentario «mismo valor que web/src/staleness.js») y `effective_availability(check, today)`: `limited` con `checked_on` > 3 dias -> `on_sale`.
   - `PERSISTED_STATUSES` no cambia (`limited`/`on_sale` no son `status`).
2. `apply_verification` (`src/ticketing.py`)
   - `ticket_check` pasa a `{state, availability, checked_on, source}` con `availability` = `info.availability` solo si es on_sale|limited|not_on_sale_yet|sold_out; si no, `None`. `broken`/`mismatch`: `availability: None`. Caso `unverifiable` y `url_ok None` (403): no se toca nada (ni availability).
   - «Vuelven a salir»: si `status == sold_out` y `info.availability in (on_sale, limited)` (en canal oficial) se quita `status` y se antepone a `history` `{on: today, change: "status", from: "sold_out", to: "on_sale"}` (max 10, mas reciente primero, sin duplicar el mismo dia). Devuelve el hecho para el informe (campo auxiliar, p. ej. funcion `back_on_sale(before, after)`).
   - `on_sale_at`: si `info.on_sale_at` y no hay `sale.on_sale_at` -> crea/rellena `sale` minimo (respetando validaciones de `src/concerts.py`: `source`/`checked_on` del `sale`); si hay uno distinto no se pisa (el informe lo da como `on_sale_mismatch`); si es igual, nada.
3. `src/ticket_monitor.py`
   - Canales: ademas de `ticket_url`, por cada `sale.channels[].url` https con `detect_provider` conocido se hace `fetcher` + `extract`. `sold_out` se persiste/considera solo si **todos** los comprobados dan `sold_out`; si alguno da `on_sale/limited` se usa ese. 403/None en un canal no cuenta como agotado. Cache `{url: (url_ok, html)}` por ejecucion: una peticion por URL y dia (misma URL en `ticket_url` y canal = una sola).
   - `verify_concert` devuelve en el resultado `availability`, `on_sale_at_found`, `on_sale_mismatch` (`{band,date,found,existing}`), `back_on_sale` (bool). `build_report` anade `back_on_sale` y `on_sale_mismatch`; `render_text` los lista («Vuelven a salir», «on_sale_mismatch»).
   - `--only-hot` + `--today`: `is_hot(concert, today)`: inscripcion/preventa/`on_sale_at` en las proximas 72 h (usa `sale.presales[]` y `sale.on_sale_at`), `ticket_check.availability == limited`, o `status == sold_out` con fecha en <=14 dias. Filtra en `run` antes de pedir nada. Un 403 no toca availability (ya cubierto, anadir test).
   - Idempotencia diaria: si `ticket_check.checked_on == today` y `source` coincide, no se vuelve a pedir esa URL (una peticion por URL y dia).
4. `src/concerts.py`: `TICKET_CHECK_AVAILABILITIES = ("on_sale","limited","not_on_sale_yet","sold_out")`; `TicketCheck.availability: Optional[str]` validado (null/ausente = None; valor invalido -> ValueError). Paridad en `worker/concerts.js`: `TICKET_CHECK_AVAILABILITIES` y `normalizeTicketCheck` devuelve `availability` (valor invalido -> `null`, no descarta el check). La API ya expone `ticket_check`; confirmar en `worker/concerts.js` que sale como `ticket_check.availability` (y `ticketCheck.availability` donde el front lo lea: `web/src/view.js`, revisar nombre) y actualizar `docs/openapi.yaml` (~l. 480: propiedad `availability` enum + null) y el test de paridad con openapi si existe.
5. `web/src/staleness.js` / `sale-state.ts`: comprobar que `limited` con >3 dias se trata como `on_sale` (ya hay `within(checkedOn, today, LIMITED_STALE_AFTER_DAYS)`); solo corregir si falla la paridad.
6. Workflow `.github/workflows/recomprobar-entradas.yml`: segundo `schedule` diario (`0 6 * * 2-7`... o `0 6 * * *` con el semanal ya incluido) y paso que ejecuta `--only-hot` cuando `github.event.schedule` es el diario (el lunes completo `--online --write`); mismo grupo de `concurrency`, mismo PR `bot/recomprobar-entradas`. Comentarios de cabecera actualizados.
7. `data/README.md`: documentar `ticket_check.availability`, caducidad de `limited`, `--only-hot`, «Vuelven a salir», `on_sale_mismatch`. CLAUDE.md (entrada BOLO-85/145) una linea.

## Tests (sin red, fixtures nuevos en `tests/fixtures/ticketing/`)

- Fixtures: `woutick_limited.html` (LimitedAvailability), `woutick_preorder_validfrom.html` (PreOrder + `validFrom` futuro), `woutick_instock.html`, reutilizar `*_sold_out.html`.
- `tests/test_ticketing_extractors.py`: limited, PreOrder+validFrom -> `not_on_sale_yet` + `on_sale_at`, InStock, SoldOut; validFrom pasado/posterior al concierto se ignora.
- `tests/test_ticketing_apply.py`: `ticket_check.availability` persistido; broken/mismatch -> None; `sold_out` -> `on_sale` quita status y anade history; `on_sale_at` propuesto, no pisa uno distinto, igual no cambia.
- `tests/test_ticketing_monitor.py`: informe «Vuelven a salir» y `on_sale_mismatch`; varios canales (agotado solo si todos; uno disponible -> no agotado; 403 en un canal no cuenta; una peticion por URL con fetcher falso que cuenta llamadas); `--only-hot` con `--today` (caso preventa en 72 h, limited, agotado a 14 dias entran; resto no).
- `tests/test_ticketing_monitor_403.py`: 403 no cambia `availability`.
- `tests/test_concerts.py` + `tests-js/concerts.test.js` + `tests-js/worker.test.js`: validacion/paridad de `availability`; API expone `ticket_check.availability`.
- Paridad: test Python que lee `web/src/shared/sale-state.ts` (regex de `LIMITED_STALE_AFTER_DAYS = N`) y lo compara con `ticketing.LIMITED_STALE_AFTER_DAYS`; caso `limited` de 4 dias = `on_sale` en Python (`effective_availability`) y en `tests-js/sale-state.test.js` / `staleness`.
- Verificacion final: `python3 -m pytest -q` y `npm test` (+ `npm run check`).

## Riesgos / dudas

- Formato de `validFrom`: viene con zona (UTC o +01:00); hay que convertir a hora de Madrid, no cortar el texto. Si no hay hora, no se propone (el campo exige `T HH:MM`).
- Ticketeras que pintan el estado por cliente: `limited` no se detectara; es degradacion aceptable (no se inventa).
- Varios canales aumentan peticiones: pausa existente de 2 s y cache por URL; el modo diario solo pide conciertos «hot».
- `history.change` solo admite texto 1-100: usar `"status"` con `from: "sold_out"`, `to: "on_sale"`; confirmar que la ficha lo pinta bien (`web/src` historial).
- El nombre exacto del campo que lee BOLO-144 (`sale`) ya esta en `sale-state.ts`; revisar si `ticketCheck` camelCase se usa en la API o solo `ticket_check` (el ticket dice `ticketCheck.availability`).
- Cron diario vs. semanal solapados el lunes: la concurrencia serializa; el lunes el diario se omite (`if` por `github.event.schedule`).
- Un PR del bot con CI que no se dispara con GITHUB_TOKEN (nota ya existente).
