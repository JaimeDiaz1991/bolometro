# Plan BOLO-75: estados del concierto e historial de cambios (alertas solo como diseño)

(El plan completo está comentado en el ticket BOLO-75; resumen operativo.)

## Alcance
Dentro: estados completos, historial por concierto + utilidad de diff entre versiones de datos, documento de diseño de alertas.
Fuera: push/email, tokens, suscripciones, Durable Object de alertas. No se modifican `data/bands/`.

## Pasos
1. Python (`src/concerts.py`): `STATUSES = ("confirmed","sold_out","cancelled","postponed","venue_changed","free")`; campo opcional `previous_venue` (1-100, sin paréntesis/HTML, solo con `venue_changed`, distinto de `venue`). Tests.
2. Worker (`worker/concerts.js`): mismo `STATUSES`, `previous_venue` en `toApiConcert`; test de paridad Py/JS.
3. JSON-LD: `venue_changed`/`confirmed` -> EventScheduled.
4. Front: claves `statusConfirmed`, `statusVenueChanged`, `statusVenueChangedFrom` (es/en), badge con texto, estilos AA, `venue_changed` no oculta «Entradas»; `favorites-view.js` usa `status === "cancelled" || "postponed"`.
5. `history` opcional (máx. 10, más reciente primero): `{on, change: status|date|venue|time|ticket_url, from, to}`; API `history: []`; tarjeta «Actualizado el…» y ficha con `<details>`.
6. `src/changes.py` (`diff_band`) + CLI `python3 -m src.changes --base <ref|dir> [--apply] [--today]`.
7. Docs: `data/README.md`, `docs/openapi.yaml`, CLAUDE.md, `docs/alertas-favoritos-propuesta.md`.
8. Verificación: pytest, npm test, npm run build.
