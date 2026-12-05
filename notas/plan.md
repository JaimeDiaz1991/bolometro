# Plan BOLO-80: Festivales como entidad propia (MVP)

Objetivo: modelar festivales (rango de fechas, recinto, web, abono) en `data/festivals.json`, enlazar conciertos con un campo opcional `festival` (slug) y exponerlos en API, front y filtro de agenda.

## Pasos (cada uno verificable)
1. Datos y modelo Python: `data/festivals.json` (lista) con `slug, name, city, venue, start_date, end_date, website (https), pass {url (https), price {amount, currency}}?, day_tickets_url?, checked_on, sources[]`. Validación en `src/festivals.py` (`load_festivals`): slug válido y único, fechas ISO con start<=end, URLs https, campos obligatorios. Empezar con `[]` (sin datos reales).
2. Campo opcional `festival` (slug) en `src/concerts.py`: formato de slug válido. Validación cruzada `check_festival_refs(concerts, festivals)`: el slug existe y `date` cae dentro del rango. Permitir `date_tbc` (día por confirmar) solo si ya existe un mecanismo equivalente. Si no existe, solo vale la fecha dentro del rango.
3. Validación JS: `worker/festivals.js` (`validateFestival`, mismas reglas) y `festival` en `worker/concerts.js`.
4. Índice y repositorio: extender `scripts/build-data-index.mjs` y `worker/repository.js` con `listFestivals`, `getFestival(slug)` (incluye `lineup`: conciertos enlazados, solo de grupos del catálogo) y filtro `festivals` en `listConcerts`.
5. API en `worker/index.js`: `GET /api/festivals` y `GET /api/festivals/:slug` (404 si no existe, ETag y cache como el resto). `/api/concerts` acepta `festivals=include|exclude|only`. Por defecto `include`, para no cambiar el comportamiento actual. Los conciertos devuelven `festival` (slug o null). Actualizar `docs/openapi.yaml`.
6. Front: ruta `/festivals/:slug` (`router.js`, `festival-view.js`, locales es/en, `head.js`) con el cartel y el abono. Añadir la ruta a `run_worker_first` y a `seo.js` (meta básica). Enlace al festival en la tarjeta si tiene `festival`. Filtro «Incluir festivales» (checkbox, `?festivals=0` lo oculta) en `filters.js`.
7. Docs: sección en `data/README.md` y línea en `CLAUDE.md`.

## Tests
- pytest `tests/test_festivals.py`: festival válido, fechas invertidas, URL http, slug duplicado, concierto con `festival` desconocido o fuera de rango. Los fixtures van en el propio test.
- vitest en `tests-js/`: `festivals.test.js` (validador), repositorio (`listConcerts` con `festivals`, `getFestival`), Worker (`/api/festivals`, 404, 304 con ETag, `?festivals=only`), front (render de la vista y filtro en `filters.js`).
- `npm run check` y `python3 -m pytest -q` en verde.

## Datos reales
Ninguno: el investigador no interviene. Solo fixtures de tests. Migrar Viña Rock queda para un ticket aparte.

## Fuera del MVP (proponer tickets nuevos)
- A. Migrar Viña Rock y otros festivales reales (investigador, fuentes y precios del abono).
- B. Sitemap y JSON-LD `Festival`/`MusicEvent` con `subEvent` para `/festivals/:slug`, más hreflang EN.
- C. Cartel con día por confirmar y agrupación por día. Cartel con grupos fuera del catálogo.
- D. Feeds iCal del festival, favoritos, mapa/cerca de mí y estados e historial del festival.
- E. Verificación de entradas del abono con `ticket_monitor`.

## Riesgos
- `listConcerts` por defecto en `include` mantiene la compatibilidad. El front debe pasar `festivals=exclude` solo si el filtro está desactivado.
- Duplicar la validación Python y JS (hay que mantenerlas alineadas). Se mitiga con casos idénticos en ambos tests.
- Duda: ¿un festival cuenta como concierto en `/api/concerts`? Se asume que sí, con `festival` informado, y se filtra con el parámetro.
- Sin verificar en navegador real (ruta nueva y filtro).
