# Plan BOLO-145: Venta 2, el monitor lee la disponibilidad y la fecha de venta

## Objetivo
Que `ticket_monitor` persista la disponibilidad de entradas (`ticket_check.availability`), detecte «vuelven a salir», compruebe todos los canales y proponga `sale.on_sale_at`, con modo `--only-hot` y workflow diario.

## Hallazgos
- `web/src/shared/sale-state.ts` ya define `LIMITED_STALE_AFTER_DAYS = 3` y lee `ticket_check.availability`; `web/src/staleness.js` ya lo reexporta. Falta el lado Python, la validación y el Worker.
- `normalizeTicketCheck` (`worker/concerts.js`) hoy descarta `availability`. `TicketCheck` (`src/concerts.py`) tampoco la tiene.
- `fetch()` devuelve `url_ok=None` con 403: `verify_concert` ya deja el concierto intacto. Hay que conservarlo.
- `PersistedStatuses`/`status` hoy no registran `history`; `HISTORY_CHANGES` ya admite `status`.

## Pasos
1. `src/ticketing.py`
   - Añadir `limited` a `AVAILABILITIES`. `_availability`: `LimitedAvailability` -> `limited` (comprable); `PreOrder`/`PreSale` -> `not_on_sale_yet`. Prioridad: InStock/OnlineOnly/InStoreOnly -> `on_sale`, luego `limited`, luego `not_on_sale_yet`, luego `sold_out`.
   - `TicketInfo` añade `valid_from: Optional[str]` (de `offers.validFrom` o `availabilityStarts`, normalizado a `YYYY-MM-DDTHH:MM` hora Madrid; si no se puede, `None`).
   - `LIMITED_STALE_AFTER_DAYS = 3` (comentario «mismo valor que web/src/staleness.js»). Función `effective_availability(check, today)`: `limited` con `checked_on` > 3 días pasa a `on_sale`.
   - `apply_verification` (solo con verdict `ok`): escribe `ticket_check.availability` (`on_sale|limited|not_on_sale_yet|sold_out|null`; `cancelled`/`postponed` van a `status` y en el check quedan `null`). `check()` con broken/mismatch no incluye availability. Con `on_sale`/`limited` y `status == sold_out`, quita `sold_out` y añade a `history` (máx. 10, más reciente primero) `{on, change: "status", from: "sold_out", to: "on_sale"}`. Solo cuenta si la URL es el canal oficial (`ticket_url` o canal de `sale.channels`).
   - `on_sale_at`: si `info.valid_from` y no hay `sale.on_sale_at`, lo propone (requiere `sale` con `source`/`checked_on` ya existentes; si no hay `sale`, solo informa). Si hay y es distinto, no lo pisa.
2. Varios canales (`src/ticket_monitor.py`): `verify_concert` y `run` comprueban además cada `sale.channels[].url` con `detect_provider` conocido (no repetidos, sin `NOT_FETCHED_PROVIDERS`). Agrega la disponibilidad: `sold_out` solo si todos los comprobados lo están; si alguno es `on_sale`/`limited`, gana el más comprable. Un 403 en un canal no cuenta como comprobado; si ninguno se comprobó, no se toca nada.
3. Informe: `build_report` añade `back_on_sale` («Vuelven a salir», con banda, fecha y canal) y `on_sale_mismatch` (banda, fecha, `sale.on_sale_at` vs página). `render_text` los lista. Se conservan las claves actuales.
4. `--only-hot` + `--today`: filtro en `run()` (`hot_concert(concert, today)`): `sale.on_sale_at`, `presales[].starts_at` o `registration_ends_at` dentro de 72 h; o `ticket_check.availability == limited`; o `status == sold_out` con fecha en los próximos 14 días. Los demás no se piden. El informe indica `only_hot`.
5. `src/concerts.py`: `TICKET_CHECK_AVAILABILITIES = ("on_sale","limited","not_on_sale_yet","sold_out")`; `TicketCheck.availability: Optional[str] = None`; `_optional_ticket_check` lo valida (valor inválido -> `ValueError`, ausente/null -> `None`).
6. `worker/concerts.js`: `TICKET_CHECK_AVAILABILITIES` idéntica, `normalizeTicketCheck` devuelve `availability` (`null` si falta; inválido -> `null` del check completo, como `state`). Revisar que `/api/concerts*` lo expone como `ticket_check.availability` (el front ya lo lee) y `docs/openapi.yaml` lo documenta. Revisar `worker/jsonld.js` por si debe usar `limited`.
7. `.github/workflows/recomprobar-entradas.yml`: segundo `cron` diario (`0 5 * * 1-6`; el lunes sigue el semanal completo) que usa `--only-hot`; el paso del monitor elige el flag según `github.event.schedule`. Misma rama `bot/recomprobar-entradas` y mismo PR; el issue del informe sigue igual. Actualizar la cabecera del workflow.
8. Documentar en `data/README.md` y en `CLAUDE.md` (línea de BOLO-85/147: `availability`, `limited`, caducidad de 3 días, `--only-hot`).

## Tests (sin red, fixtures sintéticos en `tests/fixtures/ticketing/`)
- `tests/test_ticketing_extractors.py`: fixtures `LimitedAvailability` -> `limited`; `PreOrder` + `validFrom` -> `not_on_sale_yet` con `valid_from`; `InStock` -> `on_sale`; `SoldOut` -> `sold_out`.
- `tests/test_ticketing_apply.py`: persiste `availability`; `cancelled` no se guarda como availability; broken/mismatch sin availability; vuelven a salir (quita `sold_out`, history con fecha, informe); `on_sale_at` propuesto, no pisado, `on_sale_mismatch`.
- `tests/test_ticketing_channels.py` (nuevo): dos canales, agotado solo si todos lo están; un canal con 403 no cuenta.
- `tests/test_ticketing_monitor_403.py`: añadir caso: un 403 deja intactos `availability` y `status`.
- `tests/test_ticketing_validate.py`: valores válidos, inválidos y null de `availability`.
- `tests/test_ticketing_hot.py` (nuevo): `--only-hot` con `--today` (72 h, limited, agotado a 14 días; fuera de ventana se omite).
- `tests-js/ticket-rules.test.js`: `normalizeTicketCheck` con availability válida/inválida/ausente; test de paridad de listas Python/JS (leyendo `src/concerts.py`).
- Paridad `LIMITED_STALE_AFTER_DAYS`: test que lee el valor en `src/ticketing.py` y lo compara con `web/src/staleness.js`; caso `limited` con 4 días tratado como `on_sale` en Python y en `sale-state` (ya existe base en `tests-js/sale-state.test.js`).
- Comandos: `python3 -m pytest -q`, `npm test`, `npm run check`.

## Datos reales
No hacen falta: sin investigador, solo fixtures sintéticos.

## Riesgos y dudas
- `validFrom` suele venir con zona horaria: convertir a hora de Madrid y no inventar si no hay hora.
- La regla «vuelven a salir» con un solo canal en `InStock` podría ser un falso positivo de la ticketera. Se exige canal oficial y el cambio solo va al PR del bot, que revisa una persona.
- Un canal con 403 mezclado con otro agotado: se trata como no comprobado (nunca se marca agotado por omisión).
- El workflow diario consume más peticiones: `--only-hot` las limita y mantiene la pausa de 2 s.
- Los pushes con `GITHUB_TOKEN` no lanzan CI en el PR del bot (ya documentado en el workflow).
