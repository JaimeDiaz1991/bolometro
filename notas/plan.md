# Plan BOLO-26: API multi-grupo

## Objetivo
Exponer en el Worker `GET /api/bands`, `/api/bands/:slug`, `/api/styles` y `/api/concerts?band=&style=&city=&from=&to=` (cada concierto con `band:{slug,name}`), usando solo `worker/repository.js`.

## Estado actual
- `worker/index.js`: solo `/api/concerts` (primer grupo del repo, `concertsResponse`); 404/405 JSON en inglés con nosniff; HEAD soportado.
- `repository.js` ya tiene `listBands`, `getBand`, `listConcerts({from,band,style})` (añade `band`), `listStyles`, `related`.
- `concerts.js`: `upcoming`, `normalizePrice/Status`, `isHttps`, `todayInMadrid`. Sin filtro `city`/`to`.
- El front (`web/src/api.js`) consume `/api/concerts` y usa `artist`, `sources`, `updated_on`, `today`: no romperlo.

## Pasos
1. `worker/concerts.js`: añadir `sanitizeConcert(c)` (extrae el mapeo actual, más `band` si existe) y reutilizarlo en `concertsResponse`. Verificable: tests existentes de contrato siguen verdes.
2. `worker/concerts.js`: filtros puros `city` (sin distinguir mayúsculas/acentos, comparación exacta normalizada) y rango `from`/`to` (YYYY-MM-DD válidas; `from` por defecto = hoy Madrid, y nunca antes de hoy salvo decisión contraria, ver riesgos; `to` inclusivo).
3. `worker/index.js`: pequeño router por `pathname` (sin nombres de grupos): `/api/concerts`, `/api/bands`, `/api/bands/:slug` (decodeURIComponent seguro; slug con `/` => 404), `/api/styles`. Método distinto de GET/HEAD => 405 `{error:"Method not allowed"}` con `allow: "GET, HEAD"`; resto de `/api/*` => 404 `{error:"Not found"}`; slug inexistente => 404 JSON. Helper común para HEAD (sin cuerpo) y `cache-control: public, max-age=300` en los 200.
4. `/api/concerts`: leer `band`, `style`, `city`, `from`, `to` de la query; `band`/`style`/`from` van al repository, `city`/`to` se filtran en el Worker. Parámetros de fecha inválidos => 400 `{error:"Invalid date"}` (nuevo, en inglés). Sin parámetros: todos los grupos, orden por fecha, hora (sin hora al final), ciudad. Respuesta: `{today, updated_on, sources?, concerts}`; mantener `artist` (y `sources`) cuando se filtra por un único `band` para no romper el front; sin `band`, `artist: null`. Cada concierto con `band:{slug,name}`.
5. `/api/bands`: `{bands:[{slug,name,styles}]}` ordenados por nombre. `/api/bands/:slug`: grupo saneado (`slug,name,styles,updated_on,sources` solo https, conciertos saneados con `sanitizeConcert`, `related` como resumen). `/api/styles`: `{styles:[...]}` tal como los da el repository.
6. Actualizar `web/src/api.js` solo si hace falta (el contrato retrocompatible debería bastar); no tocar la UI.
7. Documentar los endpoints en `data/README.md` o en un comentario de cabecera de `index.js` (no hay otro doc de API).

## Tests (tests-js/worker.test.js y, si crece, tests-js/worker-api.test.js; repo en memoria con 2-3 grupos, estilos con padre y `NOW` fijo)
- Filtros: `band`, `style` (incluye descendientes: `rock` trae `punk`), `city`, `from`, `to`, combinados, sin resultados => 200 con lista vacía; fechas inválidas => 400.
- Orden: por fecha, hora (nulos al final), ciudad con `localeCompare("es")`, entre grupos distintos; bands por nombre.
- `band:{slug,name}` presente en cada concierto; claves exactas del contrato actualizadas.
- 404: slug inexistente, ruta `/api/otra`, `/api/bands/`, `/api/bands/a/b`, `/api/styles/x`; ningún caso llama a `env.ASSETS`.
- 405 con `allow` y nosniff para POST en las 4 rutas; HEAD 200 sin cuerpo.
- Saneo: `ticket_url`/`source` con http => null y `sources` http filtradas en `/api/bands/:slug` y `/api/concerts`; status/price inválidos => null.
- Cabeceras: content-type JSON, nosniff, cache-control en 200.
- `worker-architecture.test.js` sigue pasando (index.js sin nombres de grupo ni `../data/`).
- Con datos reales: `/api/bands` incluye `itaca-band`; `/api/bands/itaca-band` responde 200.
- Ejecutar `npm test` y `python3 -m pytest -q`.

## Datos reales
No hacen falta; el investigador no interviene.

## Riesgos y dudas
- `from` menor que hoy: hoy `upcoming` siempre recorta pasados. Propuesta: `from` efectivo = `max(from, hoy)` (API de "próximos conciertos"); confirmar.
- Compatibilidad del front: mantener `artist` y `sources` en `/api/concerts` o migrar el front en otro ticket.
- Tamaño de `/api/bands/:slug`: incluir conciertos pasados o solo próximos (propuesta: solo próximos).
- 400 para fechas inválidas es nuevo (el ticket solo menciona 404/405); alternativa: ignorarlas.
- `city` por igualdad normalizada, no subcadena.
- `style` desconocido: propuesta 200 con lista vacía.
