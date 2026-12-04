# Plan BOLO-103: Raimundo Amador (Toledo sin precio) y Entradas.com no verificable

## Objetivo
Dar precio honesto a Toledo, registrar Entradas.com como proveedor «manual» (solo páginas guardadas, `--offline`) y hacer que `ticket_monitor` avise de precios que caducan en <=7 días y de conciertos futuros con `ticket_url` sin precio ni motivo.

## Estado actual (explorado)
- `data/bands/raimundo-amador.json`: Valencia 2026-12-05 ya tiene `price` (min 39.6, source laganzua, checked_on 2026-12-04): NO se toca. Toledo 2026-12-23 no tiene `price`.
- `src/ticketing.py`: `PROVIDER_HOSTS` (woutick, hfmncrew, universe, ticketvip, dice, taquilla); `extract()` solo trata distinto a `hfmn_crew`; `is_price_fresh` usa `PRICE_STALE_AFTER_DAYS = 14` (espejo de `web/src/staleness.js`).
- `src/ticket_monitor.py`: `build_report` (coverage, pending, no_ticket_info, alerts) y `render_text`; `no_ticket_info` solo cubre «sin ticket_url ni ticket_note».
- Tests existentes: `tests/test_ticketing_{extractors,monitor,apply,validate,affiliate}.py`, fixtures en `tests/fixtures/ticketing/`.

## Pasos
1. Datos: en `data/bands/raimundo-amador.json`, Toledo, añadir `price` `{min: 44, max: null, currency: "EUR", fees_included: null, door_min: null, source: "https://www.laganzua.net/conciertos/raimundo-amador-toledo-1017037", checked_on: <fecha real de comprobación>}` (mismo formato que Valencia). Si el investigador no puede confirmar los 44 EUR en laganzua, dejar el dato y anotarlo; no inventar. Subir `updated_on` si procede y añadir la URL de laganzua a `sources` si no está. Verif.: `python3 -m pytest -q tests/test_data*` y la validación de `src/concerts.py` pasan.
2. Proveedor: añadir `"entradas.com": "entradas_com"` a `PROVIDER_HOSTS` (`detect_provider` ya quita `www.`). Sin cambios de red: ningún intento de saltar el bloqueo; el monitor sigue siendo `--offline` con `DIR/<slug>_<fecha>.html` guardado a mano. El JSON-LD genérico de `_from_json_ld` ya sirve; solo añadir un extractor específico (como `_selector_text` de HFMN) si el fixture muestra que hace falta. Documentar que Entradas.com es «manual».
3. Fixtures sintéticos (nada copiado de la web) en `tests/fixtures/ticketing/`: `entradas_com.html` (JSON-LD `MusicEvent` con `offers` EUR 44, fecha 2026-12-23 20:30, Auditorio El Greco, Toledo), `entradas_com_no_price.html` y `entradas_com_blocked.html` (página de bloqueo/captcha sin JSON-LD: `extract` devuelve `TicketInfo` vacío con aviso y no falla).
4. Tests en `tests/test_ticketing_extractors.py`: `detect_provider("https://www.entradas.com/event/...-21343580/") == "entradas_com"`; extracción del fixture (precio 44, fecha, hora, sala, ciudad); caso sin precio y caso bloqueado. En `tests/test_ticketing_monitor.py`: `run(..., offline=dir)` con el fixture; `--write` aplica `apply_verification` sin tocar `price` si la página no lo trae.
5. Caducidad: en `src/ticket_monitor.py` añadir constante `PRICE_EXPIRY_WARN_DAYS = 7` y `expiring_prices(bands, today)` -> lista `{band, date, provider, source, expires_on, days_left}` de conciertos futuros con `price` cuyo `checked_on + PRICE_STALE_AFTER_DAYS` caiga en `today..today+7` (incluye ya caducados con `days_left` <= 0, marcados como `expired`). Prioridad a precios de agregador/manuales (`price.source` en host distinto al de `ticket_url`, o proveedor «manual»: hfmn_crew, entradas_com). Añadirlo a `build_report` como `expiring_prices` y pintarlo en `render_text` («Prices expiring within 7 days: N»). Reutilizar `PRICE_STALE_AFTER_DAYS` importado de `ticketing`, sin duplicar el 14.
6. Hueco de precio: `no_price_info(bands, today)` -> futuros con `ticket_url` sin `price` y sin motivo (`ticket_note` free/door_only/not_on_sale_yet o `status` sold_out/cancelled); incluirlo en el informe como `no_price` y en `render_text`. El motivo para «sin precio» debe definirse mirando `data/README.md` y el validador (`src/concerts.py`); si no existe un motivo explícito para precio, usar `ticket_note` en `{free, door_only, not_on_sale_yet}`. Cumple «ningún futuro con ticket_url sin precio y sin motivo sin aparecer en el informe». Test: datos sintéticos en `tmp_path`; y test sobre `data/bands/` real que, tras el paso 1, Toledo no aparece y que cualquier otro concierto del informe real es consistente con `no_price_info`.
7. Tests del informe en `tests/test_ticketing_monitor.py`: caducidad a 7 días (borde: exactamente 7 entra, 8 no; ya caducado entra), `--json` incluye `expiring_prices` y `no_price`, `render_text` los muestra, el CLI `--report` los escribe.
8. Docs: `data/README.md` (Entradas.com manual, cómo guardar la página para `--offline`, aviso de caducidad a 7 días, lista de sin precio) y la línea de verificación de entradas de `CLAUDE.md` (BOLO-85/102) con una frase. No tocar `VERSION`.
9. Revisar los otros dos casos citados, `jorge-pardo` Madrid 2027-01-29 y `celtas-cortos` Barcelona 2027-04-02: comprobar que su `price`/`source` es honesto y que salen en el informe de caducidad cuando toque. Solo cambiar datos si faltan y hay fuente.

## Tests que lo demuestran
`python3 -m pytest -q` completo (incluidos los nuevos del extractor offline, caducidad y sin-precio) y `npm test` (los datos pasan también por `worker/concerts.js`). Ejecución manual: `python3 -m src.ticket_monitor --offline tests/fixtures/ticketing --today 2026-12-05` muestra las dos secciones nuevas.

## Datos reales para el investigador (`data/`)
Solo una comprobación puntual: confirmar en https://www.laganzua.net/conciertos/raimundo-amador-toledo-1017037 el «desde 44 EUR» y la fecha de comprobación, y dejarlo en `notas/investigacion.md` (min, currency, URL, checked_on). No se guardan páginas de Entradas.com en `data/`. Las páginas para `--offline` las deja quien opere el monitor, fuera del repo.

## Riesgos y dudas
- El precio de laganzua es de agregador y caduca a los 14 días; hay que dejar claro en `source` que no es oficial (por eso el aviso del paso 5).
- No hay HTML real de Entradas.com: el extractor se prueba solo con fixtures sintéticos; su JSON-LD real podría diferir. Mitigación: aviso en `warnings` si no hay datos, nunca falso `verified`.
- Definición de «motivo» para un precio ausente: depende de `ticket_note`/`status` (ver paso 6); confirmar con el validador antes de implementar.
- Un test sobre `data/` real depende de la fecha actual; fijar `today` en los tests para que no se rompan con el tiempo.
