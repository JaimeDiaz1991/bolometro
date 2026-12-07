# Plan BOLO-15: caché de borde versionada para /api/concerts

**Objetivo:** que GET/HEAD `/api/concerts` use `caches.default` con clave versionada (datos, despliegue y día de Madrid) y un TTL que no pase de la medianoche de Madrid.

**Ya hecho (BOLO-34), no rehacer:** `etagOf`, `matchesEtag`, 304 y HEAD. El resto de rutas conserva `CACHE_CONTROL`. Sin datos de internet.

## Pasos
1. `worker/cache-control.js`: `secondsToMadridMidnight(now)`. Con la fecha siguiente a `todayInMadrid(now)`, probar 00:00 UTC de esa fecha menos 2 h y, si en Madrid aún no es ese día, menos 1 h (el cambio de hora nunca cae a medianoche). Redondear arriba, mínimo 1.
2. Mismo archivo: `n = min(86400, segundos)`; cliente `public, max-age=min(300,n), s-maxage=n, stale-while-revalidate=300`; copia guardada `public, s-maxage=n`.
3. `worker/repository.js`: `dataVersion()`, SHA-256 de `JSON.stringify({bands: rawBands, styles, coords, festivals})`, perezoso y memorizado (una vez por repositorio; nada de crypto en ámbito global).
4. `worker/index.js`: función de clave: `url.origin + /api/concerts` con `band, bandIds, style, city, from, to, festivals` en orden fijo. Solo si `q.has(name)`, con `q.get(name)` (primer valor, como el handler), vía `URLSearchParams`. Ausente y vacío quedan distintos; no reordenar `bandIds`; ignorar desconocidos. Añadir `v=dataVersion`, `d=hoy Madrid`, `c=versión del despliegue`.
5. `wrangler.jsonc`: `"version_metadata": { "binding": "CF_VERSION_METADATA" }`; `c = env.CF_VERSION_METADATA?.id ?? ""`. Cubre despliegues solo de código sin infraestructura nueva.
6. `index.js`: `route` acepta `cache = globalThis.caches?.default` (inyectable). Sin caché, se calcula como hoy pero con el nuevo Cache-Control.
7. Flujo: `match(new Request(clave))` sin cabeceras del cliente. Hit válido (con `etag`): responder 200, 304 o HEAD con cabeceras reconstruidas (`JSON_HEADERS`, `etag`, Cache-Control calculado con `now`, no el de la copia).
8. Miss (o copia sin `etag`): calcular; si es 200, hacer `put` de una copia GET con cuerpo completo (también si llegó por HEAD o con `If-None-Match`) y responder según método y etag. Los 400 y 405 no se guardan.
9. `match`, lectura de la copia y `put` en `try/catch`: cualquier fallo responde igualmente. `await put` basta (no hace falta `ctx`). `If-None-Match` null ya lo tolera `matchesEtag`.
10. Código y comentarios nuevos en inglés y ASCII; `index.js` no exporta constantes.
11. `CLAUDE.md`: en la línea de caché de `/api/*`, añadir la excepción de `/api/concerts` (TTL hasta medianoche, SWR 300, Cache API y clave). `docs/openapi.yaml` no fija valores: no tocar.

## Tests (`tests-js/worker-cache.test.js`)
Caché falsa (Map por URL, guarda clones). Instantes fijos; **ningún bucle largo con Intl** (el intento anterior superó los 5 s en CI).
- Actualizar el `it.each` de PATHS: `/api/concerts` ya no lleva `CACHE_CONTROL` (buscar con grep otros tests que lo asuman).
- Segundos y cabecera: `2026-12-02T10:00Z` da 46800; `22:59Z` da 60 (max-age=60); 25 h (`2026-10-24T22:00Z`) da 86400; `2026-10-25T00:00Z` da 82800; 23 h (`2026-03-28T23:00Z`) da 82800.
- Clave cambia con la fecha, el hash de datos y la versión de despliegue; `bandIds=` distinto de ausente; cada parámetro cuenta; orden y desconocidos no.
- Hit (sin segundo `put`) con 200, 304 y HEAD; miss por HEAD guarda el cuerpo completo; copia con `public, s-maxage=n`.
- `match` lanza, `put` lanza, copia sin `etag`: 200. 400 y 405: sin `put`.
- Concierto de ayer: con la misma caché, sale a `22:59Z` y no a `23:00Z`.
- `dataVersion` estable y distinta al cambiar bands, styles, coords o festivals.

## Riesgos y dudas
- En `*.workers.dev` (producción actual) la Cache API no guarda: hoy solo se notan las cabeceras; el caché real exige dominio propio y no se puede verificar.
- `stale-while-revalidate=300` permite a cachés ajenas al Worker servir lo de ayer hasta 5 min tras medianoche (decisión del autor). El test de medianoche cubre el Worker, no esas cachés.
- Si `version_metadata` no estuviera disponible, la clave no cambiaría en un despliegue solo de código hasta medianoche: documentarlo.
- Un repositorio inyectado sin `dataVersion` debe saltarse la caché, no fallar.
