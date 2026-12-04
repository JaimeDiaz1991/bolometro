# Plan BOLO-83: 5 conciertos de Ginebras sin ticket_url

## Objetivo
Enlazar la venta oficial en los 5 conciertos de `data/bands/ginebras.json` que tienen `ticket_url: null` (Barcelona Razzmatazz 1, Sevilla Sala Pandora, Málaga La Trinchera, La Zubia Industrial Copera, Santiago Sala Capitol) y añadir un campo opcional `notes` (visible en la UI) para el aviso de la fecha reprogramada de Santiago.

## Orden: A (investigador, datos) en paralelo con B (programador, modelo); C (datos) después de B.

## Parte A: datos reales (investigador)
Salida: `notas/investigacion-bolo83.md` y propuesta por concierto (url, fuente, fecha de comprobación). El programador aplica el JSON en el paso C.
Criterio: ticketera oficial o promotor antes que agregador. No usar Songkick, laganzua ni la ficha de taquilla.com como `ticket_url` si hay enlace oficial. Buscar por este orden: web de la sala, DICE, taquilla.com (si es la ticketera oficial de la sala, vale su URL de compra), Goldenbeat/promotor, web de Ginebras. Si no se encuentra venta verificable, dejar `null` y explicarlo.
Formato por concierto: fecha, ciudad, sala, `ticket_url` (https), 2 fuentes (`source` y `confirmed_by`, hosts distintos), hora si consta (Barcelona 21:00, Sevilla 21:00, Santiago 21:00; Málaga y La Zubia pendientes), precio si lo publica la ticketera (`price` con `checked_on`), y si el enlace es de DICE/taquilla.com comprobar que abre la página del evento correcto (no un buscador).
Santiago (05/02): confirmar la reprogramación y que las entradas anteriores valen. Debe quedar en `notes` y no en `venue`.
Aviso de fechas: hoy es 2026-12-04; comprobar que las fechas de los 5 conciertos no han pasado. Si han pasado, `upcoming()` las oculta y no hay nada que enlazar. Avisar al orquestador.

## Parte B: campo `notes` (programador)
Contrato: `notes` opcional, `str | null`, sin espacios sobrantes (strip), no vacío si existe, máx. 200 caracteres, sin HTML (rechazar `<` y `>`).
1. `src/concerts.py`: añadir `notes: Optional[str] = None` a `Concert` y una función `_optional_notes(record, position)` (como `_optional_time`/`_optional_status`), llamada desde donde se construye `Concert` (junto a `ticket_check`). Error con `Concert {position}: 'notes' ...`.
2. `tests/test_concerts.py`: caso válido, ausente y null (= None), vacío, solo espacios, no str, >200, con `<`/`>`, y 200 exactos válido.
3. `worker/concerts.js` `sanitizeConcert`: devolver `notes` solo si es string no vacío, ≤200 y sin `<`/`>`; si no, `null`. Test en `tests-js/concerts.test.js`. `nextConcert` en `worker/index.js` línea 143 no necesita `notes`.
4. `web/src/view.js` (mapeo línea ~91): pasar `notes: c.notes ?? null`. `web/src/render.js` (`renderConcert`, junto a `.place`/`timeInfo`, ~línea 112): si hay `c.notes`, añadir `el("span", { class: "notes" }, c.notes)` (`el` usa textContent; nada de innerHTML). Agenda y página de grupo comparten este renderizado. Si hay otro render del concierto (p. ej. calendario o favoritos), comprobarlo con grep de `venue`. CSS mínimo para `.notes` en `web/` (estilo discreto, contraste AA).
5. Tests vitest en `tests-js/view.test.js` y `tests-js/render.test.js`: con `notes` aparece el texto (también con `<b>` en el dato, que se muestra como texto), sin `notes` no aparece el elemento. Test de worker que `/api/bands/ginebras` devuelve `notes` en el concierto de Santiago.
6. Texto fijo: la nota es un dato en español; no se traduce vía i18n (decisión: el dato es editorial, igual que `venue`). Dejarlo anotado en `data/README.md`.
7. Docs: `docs/openapi.yaml` (propiedad `notes` en el schema Concert, nullable string, maxLength 200), `data/README.md` (campo opcional y ejemplo), `docs/plantilla-alta-grupo.md` (mencionar `notes` para reprogramaciones y avisos). Línea breve en `CLAUDE.md` bajo Estructura.
8. Comprobar que `src/ticketing.py` (`apply_verification`) y `src/ticket_monitor.py` conservan `notes` (si reconstruyen `Concert`/dict a mano, propagar el campo). Test o aserción de que el informe no cambia.

## Parte C: datos (programador, tras A y B)
1. Editar `data/bands/ginebras.json` con lo del investigador: `ticket_url`, `confirmed_by`, `time`, `price` y `checked_on` actualizados. Santiago: `"notes": "Fecha reprogramada: las entradas anteriores siguen siendo válidas"` (74 caracteres, `venue` intacto).
2. Test de datos (nuevo `tests/test_data_ginebras.py` o ampliar uno existente): los 5 conciertos identificados por fecha y ciudad tienen `ticket_url` https del host oficial esperado (o `null` justificado en la investigación); Santiago tiene exactamente ese `notes` y su `venue` no lo contiene; ningún `ticket_url` de Ginebras apunta a songkick, laganzua o ficha de taquilla.com cuando hay oficial; el fichero valida con el cargador de `src/`.
3. Regenerar el índice: `npm run build:data` (el archivo generado no se versiona).

## Verificación
- `python3 -m pytest -q`
- `npm test` (incluye `build:data`) y `npm run build`
- `python3 -m src.ticket_monitor`: el % de enlaces válidos no baja y los 5 conciertos ya no cuentan como sin enlace.
- Manual: `npm run dev`, ver `/bands/ginebras` y la agenda: botón «Entradas» en los 5 y la nota visible en Santiago.

## Riesgos y dudas
- Fechas ya pasadas respecto a hoy (2026-12-04) o venta agotada/cerrada: no habría enlace útil. Si se agotó, usar `status: "sold_out"` solo si una fuente lo confirma.
- Sevilla, Málaga y La Zubia solo aparecen en taquilla.com: si es la única ticketera, es la oficial y se enlaza; si la sala o el promotor venden en otro sitio, tiene prioridad ese.
- Santiago: puede que el evento original y el reprogramado tengan URLs distintas; usar la vigente. Si la ticketera cambia el estado, `ticket_check` podría ocultar el botón (`broken`/`mismatch`).
- Homónimos de «Ginebras»: verificar que el evento es del grupo correcto (ver plantilla de alta).
- `notes` va a la API pública y al HTML: validar en las 3 capas (Python, Worker, front) y renderizar siempre con textContent.
- Si los 2 requisitos de fuente distinta (`confirmed_by`) no se cumplen en algún concierto, el test de hosts existente puede fallar; revisar `src/concerts.py` línea ~172.
