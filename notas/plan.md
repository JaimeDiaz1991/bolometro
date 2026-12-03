# Plan BOLO-38: precios y enlaces de compra solo en Itaca Band

## Objetivo
Que todos los conciertos futuros con entradas a la venta (ginebras, lagwagon, talco, itaca-band) tengan `price` y `ticket_url` cuando la página de venta los muestre, y que haya tests que demuestren que la API y el render los muestran para grupos distintos de Itaca Band.

## Diagnóstico (ya hecho)
- El código (`src/concerts.py`, `worker/concerts.js`, `web/src/view.js`, `render.js`, `format.js`) es genérico: no hay filtros ni IDs de grupo fijados. No es un fallo de front ni de backend.
- Causa: DATOS. `itaca-band.json` tiene 8/9 `price` y `ticket_url`. `ginebras.json` tiene 11 conciertos, 6 `ticket_url` y 0 `price`. `lagwagon.json` (4) y `talco.json` (4) tienen 0 en ambos.
- `data/README.md`: `price` no se inventa ni se estima. Solo se pone si la página de venta lo muestra, con `price.source` y `checked_on`.

## Pasos
1. (investigador) Para cada concierto con fecha >= 2026-12-03 de ginebras, lagwagon y talco (y el concierto sin datos de itaca-band), buscar en la página oficial de venta o ticketera (Ticketmaster, Wegow, Dice, Entradas.com, web de la sala, etc.):
   - `ticket_url` (https, a la ficha del concierto, no a la home).
   - `price` solo si la página lo muestra, con `price.source` (URL) y `checked_on` (2026-12-03). Formato idéntico al de `data/bands/itaca-band.json`.
   - Si no hay dato fiable, dejar `null` y anotar el motivo en `notas/investigacion.md`.
   - Respetar la regla de 2 fuentes por concierto de `docs/plantilla-alta-grupo.md` y no modificar otros campos.
   - Verificable: `python3 -m pytest -q tests` sigue validando los JSON.
2. (programador) Tests pytest en `tests/`: para cada `data/bands/*.json`, todo `ticket_url` no nulo es https. Todo `price` no nulo cumple el esquema y trae `source` https y `checked_on`. Todo concierto con `price` tiene `ticket_url`. Opcional: un test que fije un mínimo de cobertura por grupo (que ginebras, lagwagon y talco tengan al menos un concierto futuro con `ticket_url`), solo si el investigador encuentra datos.
3. (programador) Test JS (vitest) en `tests-js/`, primero comprobando si ya existe uno equivalente en `worker-api.test.js`, `render.test.js` o `band-card.test.js`:
   - `/api/concerts?band=<otro grupo>` devuelve `price` y `ticket_url` de ese grupo.
   - `render` pinta precio y enlace (`<a href>` con `rel` seguro) para un concierto de un grupo distinto de itaca-band, y no los pinta si son `null`.
   - Usa datos reales del `data-index` generado o un fixture con otro grupo.
4. No tocar `VERSION`, no hacer push ni merge.
5. Verificación final: `python3 -m pytest -q`, `npm test`, `npm run build`.

## Datos del investigador
- Salida: edición directa de `data/bands/{ginebras,lagwagon,talco,itaca-band}.json` más `notas/investigacion.md` (tabla concierto | ticket_url | price | fuente | comprobado | notas).
- Moneda y formato de `price`: los mismos que en itaca-band.json (copiar su estructura).

## Riesgos y dudas
- Puede que algunas ticketeras no muestren precio sin JS, o que los conciertos sean de entrada libre o sin venta anticipada. En ese caso queda `null` y se documenta. Así que "todos" puede ser inalcanzable: el criterio de aceptación es "todos los que tengan dato verificable".
- Los enlaces de ticketeras pueden caducar o llevar parámetros de tracking: limpiarlos.
- Hay que tener cuidado con homónimos y fechas de conciertos ya pasados (hoy 2026-12-03).
- Un test que exija cobertura mínima de datos puede romperse si el concierto pasa a ser pasado. Usar condiciones sobre estructura, no sobre fechas.
