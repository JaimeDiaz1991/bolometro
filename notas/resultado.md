# Resultado BOLO-15: caché de borde para /api/conciertos

## Archivos tocados
- `worker/conciertos.js`: `sha256Hex`, `coincideEtag`, `claveCache`, `segundosHastaMedianoche`.
- `worker/index.js`: `respuestaCacheada` (Cache API, ETag, 304, HEAD), opciones `cache` y `ctx`, cabecera
  `public, max-age=min(300,s), s-maxage=min(86400, hasta medianoche Madrid), stale-while-revalidate=300` (cambiado tras la revisión).
- `tests-js/conciertos.test.js`, `tests-js/worker.test.js`, `CLAUDE.md` (una nota). Sin dependencias nuevas; `VERSION` y `wrangler.jsonc` intactos.

## Tests añadidos
- Unitarios: sha256Hex, coincideEtag (7 casos), claveCache, segundosHastaMedianoche (23:30, 00:30, cambios de hora de marzo y octubre, límites 1 y 86400, barrido anual).
- Worker (con `cacheFalsa`): segundo GET desde caché, 304/200, HEAD y HEAD 304, POST 405 sin tocar caché, cambio de datos,
  medianoche con caché poblada, max-age = min(300, s-maxage), sin caché y uso de `ctx.waitUntil`.
- Actualizado el test existente de `cache-control`.

## Correcciones de la revisión
- La copia en caché lleva `cache-control: public, s-maxage=<hasta medianoche>`.
- `cache.match`/`cache.put` en try/catch (put síncrono o async, con o sin ctx): si fallan se responde 200 calculando.
- Copia sin `etag` = fallo de caché (recalcula); `coincideEtag` devuelve false si el etag no es cadena.
- `stale-while-revalidate` 604800 -> 300.

## Resultado
- `npm test`: 87 passed (7 archivos). `python3 -m pytest -q`: 49 passed.

## Nota
En `*.workers.dev` la Cache API no guarda; allí solo funcionan ETag/304 y las cabeceras (aceptado).
