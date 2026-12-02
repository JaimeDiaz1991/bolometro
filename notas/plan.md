# Plan BOLO-15: caché de borde versionada para /api/conciertos

## Objetivo
Servir GET/HEAD /api/conciertos desde la Cache API del Worker con clave = hash de los datos + hoy (Madrid), con ETag/304 y
`Cache-Control: public, max-age=300, s-maxage=86400, stale-while-revalidate=604800`, sin infraestructura nueva.

## Decisiones de diseño
- **Hash**: `crypto.subtle.digest("SHA-256", TextEncoder)` (global en Workers y en Node 20+, sin dependencias), hex truncado
  a 32 caracteres. Helper `async function sha256Hex(texto)` en `worker/conciertos.js` (puro, testeable).
- **Dos hashes, ambos del contenido servido**:
  - `hashDatos = sha256(JSON.stringify(datos))`, memoizado con `WeakMap` por objeto `datos` (en producción se calcula una vez por isolate).
  - `etag = "\"" + sha256(cuerpo) + "\""`, donde `cuerpo = JSON.stringify(respuestaConciertos(datos, hoy))`. Como el cuerpo incluye
    `hoy`, el ETag cambia con los datos y con la fecha, y es exactamente el hash del contenido servido (nunca de datos sin filtrar).
- **ETag fuerte** (`"..."`, sin `W/`): el cuerpo es byte a byte idéntico para la misma clave. Aviso: Cloudflare puede degradarlo a débil al
  comprimir. Por eso la comparación de `If-None-Match` usa comparación **débil** (RFC 9110 para GET/HEAD): quita `W/`, admite lista
  separada por comas y `*`.
- **Clave de caché**: `Request` GET sintético `https://cache.bolometro.invalid/api/conciertos/<hashDatos>/<hoy>`. Siempre GET (aunque la
  petición sea HEAD), ignora la query string (`?x=1` no fragmenta) y rota sola a medianoche de Madrid. Datos nuevos = despliegue nuevo = hash nuevo; no hay purga.
- **Inyección para tests**: nueva opción `cache` en el tercer parámetro de `manejar`, `{ ahora, datos, cache = globalThis.caches?.default, ctx }`.
  Interfaz mínima `{ match(req), put(req, res) }`. Los tests pasan un fake basado en `Map` (en Node no existe `caches`).
  `export default.fetch(request, env, ctx)` pasa `ctx` y `put` va en `ctx.waitUntil(...)` (si no hay `ctx`, se hace `await`).
  Sin `cache` disponible, el código calcula y responde igual (degradación limpia).
- **Flujo** en la rama `/api/conciertos` tras el control de método (405 intacto):
  1. `hoy = hoyEnMadrid(ahora)`; calcular clave.
  2. `cache.match(clave)`; si hay copia, usar su cuerpo y su ETag. Si no, calcular cuerpo y ETag, y `put` de la respuesta 200 con las cabeceras.
  3. Si `If-None-Match` coincide: 304 sin cuerpo, con `ETag` y `Cache-Control`.
  4. HEAD: 200 con las mismas cabeceras y sin cuerpo. GET: 200 con cuerpo.
  5. Cabeceras del 200: `content-type`, `cache-control`, `etag`.
  Refactor: función interna `respuestaCacheada(...)` en `worker/index.js`, para que `manejar` siga corto.

## Pasos (cada uno verificable con `npm test`)
1. Escribir primero los tests (rojos), empezando por `sha256Hex` y `coincideEtag` en `tests-js/conciertos.test.js`.
2. Implementar `sha256Hex`, `coincideEtag` y `claveCache` en `worker/conciertos.js`.
3. Escribir los tests del Worker con un `cacheFalsa()` basado en `Map`.
4. Implementar el flujo en `worker/index.js` con la cabecera nueva, `ETag`, 304 y la opción `cache`/`ctx`.
5. Actualizar el test existente que espera `cache-control: public, max-age=300` (el valor nuevo es el largo).
6. Actualizar `CLAUDE.md` (sección `worker/`, una línea sobre la caché) y ejecutar `npm test` y `python3 -m pytest -q`.

## Archivos a tocar
- `worker/conciertos.js`: `sha256Hex`, `coincideEtag`, `claveCache`.
- `worker/index.js`: flujo con caché, ETag, 304, HEAD, `ctx`.
- `tests-js/conciertos.test.js` y `tests-js/worker.test.js`.
- `CLAUDE.md`: una nota. `wrangler.jsonc` no cambia: la Cache API no necesita binding. `VERSION` no se toca (lo sube el despachador).

## Tests (escribir antes del código)
Unitarios:
- `sha256Hex` es determinista: mismo texto da mismo hash, texto distinto da hash distinto, y devuelve 32 caracteres hex.
- `coincideEtag`: exacto, `W/"x"`, lista `"a", "x"`, `*`, y no coincidencia.
- `claveCache`: cambia con la fecha (mismos datos) y cambia con los datos (misma fecha).

Worker, con `cacheFalsa`:
- 200 trae `cache-control` exacto, `etag` entrecomillado y cuerpo igual que antes.
- Dos GET seguidos: el segundo sale de la caché y `put` se llama una sola vez. El ETag es idéntico. `?x=1` usa la misma clave.
- `If-None-Match` con el ETag da 304 sin cuerpo, con `etag` y `cache-control`. Con ETag distinto da 200.
- HEAD da 200, sin cuerpo, con `etag` y `cache-control` iguales a los del GET. HEAD con `If-None-Match` da 304.
- POST sigue dando 405 con `allow: GET, HEAD` y sin tocar la caché.
- Cambio de datos (mismo `ahora`): clave y ETag distintos y no se reutiliza la copia anterior.
- **Medianoche**: con `datos` que tienen un concierto el 2026-12-01 y `ahora` 2026-12-01T22:30Z (23:30 Madrid) aparece. Con
  2026-12-01T23:30Z (00:30 del 2 en Madrid) y la **misma caché ya poblada** no aparece, el ETag es otro y `hoy` es "2026-12-02".
  Un `If-None-Match` con el ETag de ayer da 200, no 304.
- Sin `cache` (undefined): responde 200 correctamente.
- Los tests existentes siguen verdes (assets, 404, query string, datos reales).

## Riesgos y dudas abiertas
1. **Cache API inactiva en `*.workers.dev`**: la web está en `bolometro.agentes-lab.workers.dev`, donde `caches.default` no guarda nada.
   Allí solo funcionarían ETag/304 y las cabeceras. El código debe degradar sin error. La caché de borde real requiere dominio propio
   (fuera de alcance). Hay que decirlo en el comentario del ticket.
2. **Desfase en cachés de terceros**: un caché compartido (CDN, proxy) que respete `s-maxage=86400` y SWR de 7 días puede servir la lista
   de ayer pasada la medianoche. La clave de la Cache API rota sola, pero la URL pública no cambia. Propuesta, pendiente de visto bueno:
   `s-maxage = min(86400, segundos hasta la medianoche de Madrid)`, y mantener SWR. El plan por defecto usa los valores literales del ticket
   y documenta el límite.
3. ETag fuerte frente a compresión de Cloudflare (ver arriba): se mitiga con comparación débil.
4. El hash sobre `JSON.stringify(datos)` depende del orden de las claves: es determinista para un mismo despliegue, que es lo que se necesita.
5. Memoización por isolate: si cambian los datos hay despliegue nuevo, así que no hay invalidación que gestionar.

## Criterios de aceptación
- `npm test` y `pytest` en verde. Todos los tests de arriba existen y pasan.
- Cabeceras exactas del ticket en GET y HEAD. `ETag` = hash del contenido servido (datos + hoy). 304 con `If-None-Match`.
- La clave cambia con la fecha de Madrid y con el hash de los datos. Pasada la medianoche de Madrid no sale un concierto de ayer, aunque la caché esté poblada.
- 405 intacto para otros métodos. Sin dependencias nuevas ni cambios en `wrangler.jsonc`. Sin `caches` disponible, el Worker sigue funcionando.

## Decisión aprobada (usuario)
- `s-maxage = min(86400, segundos hasta la próxima medianoche de Europe/Madrid)` (mínimo 1), con `max-age=300` y
  `stale-while-revalidate=604800` sin cambios. Helper puro `segundosHastaMedianoche(ahora)` en `worker/conciertos.js`,
  con tests (23:30 → 1800 s; 00:30 → 84600 s; cambio de hora de octubre/marzo sin romper; nunca < 1 ni > 86400).
  Esto sustituye al valor literal 86400 de los pasos y tests del plan. `max-age` también debe ser min(300, s-maxage).
- Cambio autorizado por el usuario al pedir autonomía (hallazgo del revisor): `stale-while-revalidate` pasa de 604800 a 300 en el
  Cache-Control del cliente, para que cachés intermedias no sirvan la lista de ayer más de 5 min. La copia en la Cache API lleva
  `public, s-maxage=<hasta medianoche>`.
- Aceptado: en `*.workers.dev` la Cache API no guarda; solo ETag/304 y cabeceras.
