# Plan BOLO-85: verificación automática de entradas

## Objetivo
Un módulo Python puro (`src/ticketing.py`, stdlib) que extrae de HTML de cada ticketera fecha, hora, puertas, sala, precio, gastos y disponibilidad, los cruza con el concierto y emite un informe de monitor. El front y el Worker aplican el mínimo para que nunca se vea un precio sin fuente, caducado o de un enlace roto.

## Estado actual (ya hecho, no se rehace)
- `src/concerts.py`: `Price` (min/max/currency/fees_included/door_min/source/checked_on), `status` (sold_out, cancelled, postponed, free), `checked_on` por concierto. Validador completo.
- `worker/concerts.js`: `normalizePrice` y `normalizeStatus`. `price` sin `source` o `checked_on` ya se anula (null).
- `web/src/view.js`: `ticketAction` (sold_out da botón secundario «Agotado»; cancelled y postponed ocultan el botón), `formatPrice` («Desde X €», gastos, taquilla) y `pricePending`. `web/src/staleness.js`: aviso sobre `checked_on` del concierto (14 días).
- `render.js`: etiqueta de estado, `price-pending` y botón secundario ya existen.

## Huecos que cubre este ticket
1. El precio no tiene frescura propia: `price.checked_on` viejo se sigue mostrando.
2. No hay estado de verificación del enlace (válido, roto, no coincide), así que «Entradas» no se oculta.
3. No existe ningún extractor, validación cruzada ni monitor.
4. La disponibilidad `not_on_sale_yet` no está modelada.

## Decisiones de diseño
- `status` del dato queda como está. La disponibilidad del extractor es un vocabulario aparte (`on_sale`, `sold_out`, `cancelled`, `postponed`, `not_on_sale_yet`) y se mapea: `sold_out`, `cancelled` y `postponed` pasan igual a `status`; `on_sale` da `null`; `not_on_sale_yet` queda solo en el informe y no se persiste en `status`. No se amplía `STATUSES`, para no tocar el contrato de la API ni OpenAPI.
- Campo nuevo opcional por concierto: `ticket_check` = `{ "state": "ok" | "broken" | "mismatch", "checked_on": AAAA-MM-DD, "source": https-url }`. Ausente significa «sin verificar» y el enlace se muestra como hasta ahora, para no romper los datos existentes. `broken` o `mismatch` ocultan «Entradas». Esto es la trazabilidad de la verificación (source y checked_on propios).
- Frescura: `PRICE_STALE_AFTER_DAYS = 14`, constante en `web/src/staleness.js` y su espejo en `src/ticketing.py`. Un precio con `checked_on` más viejo que el umbral se trata como desconocido y se muestra «Precio por confirmar». Nunca se muestra como verificado ni caducado.
- Sin red en tests. El CLI hace `urllib.request` solo si se pasa `--online`. Por defecto trabaja con ficheros HTML locales.

## Pasos (cada uno verificable; tests primero)
1. Fixtures sintéticos en `tests/fixtures/ticketing/<ticketera>.html`: woutick, hfmn_crew, universe, ticketvip, dice, taquilla. Cada uno con JSON-LD `schema.org/Event` más 1 o 2 detalles propios de la ticketera. Variantes: `*_sold_out.html` (`SoldOut` en `availability`), `*_no_price.html` y un HTML roto. Los fixtures declaran en un comentario que son sintéticos, con host y datos ficticios (`example`). No se reproducen páginas reales.
2. Tests de contrato `tests/test_ticketing_extractors.py`, escritos antes del código. Por ticketera: `extract(html, url)` devuelve un `TicketInfo` con date, time, doors, venue, city, price_min, price_max, fees_included, currency y availability. Además: HTML sin datos da `TicketInfo` vacío (campos `None`, sin lanzar), `detect_provider(url)` por host y host desconocido da `None`.
3. `src/ticketing.py`, parte extractores:
   - `TicketInfo` (dataclass congelada) y `Availability` (tupla cerrada).
   - Extractor común basado en JSON-LD con `html.parser` y `json`. `schema.org/ItemAvailability` se mapea a on_sale, sold_out o not_on_sale_yet (`PreOrder` y `PreSale`). `EventCancelled` y `EventPostponed` salen de `eventStatus`. Precios de `offers.price`, `lowPrice` y `highPrice`.
   - Un adaptador fino por ticketera para lo que no va en JSON-LD (puertas, gastos). Solo si el fixture lo demuestra.
   - Nunca se inventa: un campo ausente es `None`. Moneda distinta de EUR da precio `None` y aviso.
4. Tests `tests/test_ticketing_validate.py` de la validación cruzada: coincide (fecha igual, ciudad y sala normalizadas sin tildes ni mayúsculas, con tolerancia por contención), fecha distinta, ciudad distinta, sala distinta, y datos ausentes en la página (resultado `unverifiable`, no `mismatch`).
5. Parte validación en `src/ticketing.py`: `cross_check(concert, info)` devuelve `Verdict(state, alerts[])`, con state `ok`, `mismatch` o `unverifiable`. Si es `mismatch` hay alerta con motivo (campo, esperado, hallado) y el enlace no se da por bueno.
6. Tests y código de `apply_verification(concert_dict, info, url_ok, today)`, función pura que devuelve el dict del concierto actualizado:
   - Enlace caído (`url_ok=False`) o `mismatch`: `ticket_check.state` `broken` o `mismatch`. Precio y status no se tocan.
   - `ok` con precio extraído: `price` con `source` = URL de la ticketera y `checked_on` = hoy. `fees_included` solo si la página lo dice.
   - `ok` sin precio: se conserva el precio anterior solo si su `checked_on` sigue fresco; si no, se elimina.
   - Disponibilidad `sold_out`, `cancelled` o `postponed`: se actualiza `status`.
   - Invariante probado con tests de propiedad sencillos: nunca sale un `price` sin `source` y `checked_on`.
7. Validador en `src/concerts.py`, con tests en `tests/test_concerts.py`: `ticket_check` opcional (estado cerrado, `checked_on` ISO, `source` https). Campo `ticket_check` en `Concert`. Un test sobre `data/bands/*.json` reales comprueba que todo `price` tiene `source` y `checked_on` y que ningún `ticket_check.state` es `broken` o `mismatch` con `ticket_url` expuesto. Hoy los datos reales no tienen `ticket_check`, así que debe seguir en verde.
8. Tests de monitor `tests/test_ticketing_monitor.py` y código `src/ticket_monitor.py`:
   - `build_report(results)` calcula `% enlace válido`, `% precio verificado` (price fresco con source), conteo por disponibilidad y lista de alertas. Salida en texto y JSON.
   - CLI `python3 -m src.ticket_monitor [--offline DIR | --online] [--json] [--write]`. Por defecto lee `data/bands/` y las páginas guardadas en `--offline DIR`. `--online` hace GET con `urllib` (timeout, User-Agent genérico, una petición por URL y espera entre peticiones). El informe diario se escribe en `notas/monitor-entradas.md`. `--write` es opt-in para aplicar `apply_verification` sobre `data/`. Sin `--write` solo informa.
   - Test del CLI con `tmp_path` y sin red.
9. Front, tests primero en `tests-js/` (se amplían `staleness.test.js`, `format-price.test.js` y `render.test.js`, o un fichero nuevo `ticket-rules.test.js`):
   - `staleness.js`: `isPriceFresh(price.checked_on, today)` con `PRICE_STALE_AFTER_DAYS`.
   - `view.js`: precio caducado o sin `source` o `checked_on` da `price: null` y por tanto «Precio por confirmar». `ticketAction` devuelve null si `ticket_check.state` es `broken` o `mismatch`. Se mantiene sold_out como botón secundario con etiqueta «Agotado».
   - Textos nuevos solo si hacen falta, en `es.json` y `en.json`.
10. Worker, tests primero en `tests-js/`: `worker/concerts.js` añade `normalizeTicketCheck` (estado cerrado, fecha ISO y https; si no, `null`) y lo expone como `ticket_check`. La API lo expone siempre (`null` si no hay). Se actualiza `docs/openapi.yaml`, y el ETag cambia solo al cambiar el cuerpo.
11. Docs: sección en `data/README.md` (`ticket_check`, frescura del precio, flujo del monitor) y una línea en `CLAUDE.md` bajo «Estructura». No se tocan `VERSION`, Jira ni git.
12. Verificación final: `python3 -m pytest -q` y `npm test`. Ambos en verde, sin red.

## Tests que lo demuestran (resumen)
- Contrato por ticketera (6 fixtures, más variantes agotado y sin precio).
- Validación cruzada: fecha, ciudad y sala; el desajuste no enlaza y genera alerta.
- `apply_verification`: ningún precio sin `source` y `checked_on`; sin dato, ausente.
- Monitor: porcentajes y alertas, CLI sin red.
- Validador Python y normalizador del Worker de `ticket_check`.
- Front: precio caducado da «por confirmar», enlace roto o no coincidente oculta «Entradas», sold_out da «Agotado» y botón secundario.

## Datos reales del investigador
No hacen falta. No se inventa nada en `data/` y esta iteración no modifica `data/bands/*.json`. Un ticket posterior puede pedir al `investigador` HTML real guardado como fixtures de regresión en `tests/fixtures/ticketing/real/` (HTML de la página pública, URL y fecha de captura), con fuente por fichero.

## Fuera de alcance (subtickets BOLO-82, BOLO-83, BOLO-84 y siguientes)
- Extractores contra el HTML real y actual de cada ticketera (los fixtures son sintéticos; los selectores reales pueden diferir).
- Ejecución programada del monitor (cron o GitHub Actions) y publicación del informe diario fuera del repo.
- Aplicar `--write` sobre los datos reales y backfill de `ticket_check` y precios en las bandas existentes.
- Aviso por email, Slack u otro canal; panel web del monitor.
- Proxies, captchas, JS renderizado o APIs privadas de las ticketeras. Si una ticketera exige JS, queda como «no se puede obtener», sin dato.
- Otras monedas y `not_on_sale_yet` persistido en la API (cambio de contrato).
- Frescura por campo de fecha, hora y sala (en esta iteración solo `price` y `ticket_check` llevan `checked_on` propio; el resto usa el `checked_on` del concierto).

## Riesgos y dudas abiertas
- Los fixtures sintéticos validan nuestro contrato, no la realidad: el éxito en producción depende de BOLO-82/83/84.
- Términos de uso y robots de las ticketeras para scraping: el modo `--online` es opcional y manual; revisar antes de automatizarlo.
- Umbral de 14 días para el precio: valor provisional, pendiente de confirmar con el negocio.
- La comparación de sala y ciudad por texto genera falsos desajustes (alias de salas). Se mitiga con normalización y resultado `unverifiable` ante la duda, pero puede requerir una tabla de alias.
- «Desde X €» ya existe en `priceFrom`; hay que comprobar que el texto sea exactamente ese y no duplicar claves i18n.
