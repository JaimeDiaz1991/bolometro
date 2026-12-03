# Plan BOLO-33: Alta de 2-3 grupos reales de estilos afines

## Objetivo
Dar de alta 2 grupos reales (total 4) con conciertos futuros en España y 2 fuentes de hosts distintos por concierto, de modo que directorio, filtros y «relacionados» tengan datos reales que mostrar.

## Candidatos (a confirmar por el investigador; no verificados)
Hoy 2026-12-03: solo valen conciertos con fecha > 2026-12-03.
1. **Ska-P** (slug `ska-p`): primary `ska`, secondary `punk`. Madrid, activos desde 1994, Vallecas. Relaciona con Itaca Band (mismo primary: 3 pts) y con Ginebras (primary de Ginebras `punk` está en secondary: 2 pts). Es el puente entre los dos grupos existentes.
2. **Biznaga** (slug `biznaga`): primary `punk`, secondary `pop`. Madrid, punk. Relaciona con Ginebras (primary + secondary compartido: 4 pts) y con Ska-P (+3 si se da de alta).
Reservas si alguno no tiene concierto futuro con 2 fuentes: Melenas (indie/pop, Pamplona), Zoo (ska/reggae, Mallorca... comprobar), Bongo Botrako (ska/reggae, Madrid).
Homónimos: comprobar que «Ska-P» y «Biznaga» no se confunden con otros artistas homónimos (ciudad de origen, discográfica, años).
Tercer grupo opcional solo si hay tiempo; criterio mínimo: ≥3 grupos en total (ya se cumple con 1 nuevo; objetivo 2).

## Pasos del investigador (agente `investigador`, sigue `docs/plantilla-alta-grupo.md`)
1. Para cada candidato: web/redes oficiales (https), agenda oficial, y al menos otra agenda independiente (Songkick, Ticketmaster, Taquilla, La Ganzúa, etc.).
2. Listar solo conciertos con fecha > 2026-12-03 en España. Cada concierto: 2 fuentes de hosts distintos (`source` + `ticket_url` o `confirmed_by`). Si no hay 2 fuentes, se descarta ese concierto; no inventar.
3. Escribir `data/bands/<slug>.json` con el formato de `data/bands/ginebras.json` (slug, name, styles.primary/secondary de `data/styles.json`, updated_on 2026-12-03, sources, concerts con date, time, doors, city, venue, ticket_url, source, confirmed_by, checked_on). Fechas ISO, hora HH:MM o null, URLs https.
4. Registrar fuentes, homónimos descartados y candidatos rechazados en `notas/investigacion.md`.
5. Si un candidato queda sin conciertos válidos, pasar a una reserva.

## Pasos del programador
1. No tocar `src/` ni `worker/` salvo fallo detectado: el Worker lee `data/bands/*.json` por `scripts/build-data-index.mjs` (`npm run build:data`), así que los grupos nuevos entran solos.
2. Ejecutar `python3 -m pytest -q`. Los tests de `tests/test_concerts.py` ya validan datos reales: `test_every_real_concert_has_two_source_hosts`, `test_real_bands_are_several_and_distinct`, `test_every_real_band_has_a_future_concert`.
3. Subir el umbral de `test_real_bands_are_several_and_distinct` de `>= 2` a `>= 3` (criterio del ticket).
4. Añadir un test (Python o vitest) que, con los datos reales, compruebe que cada grupo nuevo tiene al menos un relacionado (`related` de `worker/repository.js`, o `rankRelated` de `worker/related.js`) y que `ska-p` relaciona con `itaca-band` y `ginebras` (solo si ese es el alta final).
5. Ejecutar `npm test` (regenera el índice) y `npm run build`.
6. Tests que dependen de datos reales y hay que vigilar (los demás usan fixtures):
   - `tests-js/worker.test.js` (usa `realBands`; compara `realConcerts.length`, línea 82; debería seguir cumpliéndose).
   - `tests-js/worker-api.test.js` líneas 134-137 (Itaca listado) y línea 59 (`toHaveLength(4)` ciudades; comprobar si usa fixtures o datos reales).
   - `tests-js/build-data-index.test.js` línea 48 (compara con `data/bands`).
   - `tests-js/head-meta.test.js` y `tests/test_project.py`: prohíben «itaca» en `web/index.html`, locales y assets; los nuevos nombres no deben aparecer ahí tampoco (no hardcodear grupos).
   - `scripts/generar-iconos.mjs` línea 34 menciona «Itaca Band» (og-image); fuera de alcance, no se cambia.
7. Revisar `web/src` por conteos o nombres fijos: la búsqueda no encontró grupos concretos en `web/src` ni en `web/index.html`; solo hay que verificar a mano en el navegador (`npm run dev`) que el directorio muestra 4 grupos, los filtros por estilo `punk`/`ska` listan los esperados y la página de grupo muestra «relacionados».

## Riesgos y dudas
- Los candidatos no están verificados: pueden no tener fechas futuras en España con 2 fuentes. Hay reservas.
- Estilos: `ska` y `punk` existen; no hay `ska-punk`. No inventar estilos; proponerlo en `notas/investigacion.md` si hace falta.
- Ciudades con grafía distinta (p. ej. «La Zubia (Granada)») afectan al criterio de misma ciudad en `related`; usar grafías simples.
- Posibles cambios de fecha o cancelaciones: reflejar `checked_on` real.

## Nota final (orquestador)
Los candidatos Ska-P, Biznaga, Melenas, Bongo Botrako y Zoo no tenían conciertos futuros en España; el alta final fue Talco (punk/ska) y Lagwagon (punk). Ver notas/investigacion.md.
