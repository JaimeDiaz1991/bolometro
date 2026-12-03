# Plan BOLO-34: Caché de borde versionada para el modelo multi-grupo (retoma BOLO-15)

## Objetivo
Que todas las respuestas 200 de `/api/*` lleven un `ETag` derivado de su cuerpo, respondan 304 a `If-None-Match` y se puedan cachear en el borde con `s-maxage` y `stale-while-revalidate`, sin tocar el modelo de datos ni el front.

## Estado actual
- `worker/index.js`: la función `ok(request, body)` es el único punto que emite 200 (concerts, bands, bands/:slug, related, styles) con `cache-control: public, max-age=300`. No hay ETag ni 304.
- Errores (404, 400, 405) usan `json()` y no llevan `cache-control`. Debe seguir así (`tests-js/worker.test.js` línea 107 exige `cache-control` nulo en el 405).
- Tests que fijan el valor actual de la cabecera: `tests-js/worker.test.js` línea 39 y `tests-js/worker-api.test.js` líneas 74 y 95 (`"public, max-age=300"`). Hay que actualizarlos.
- Regla del repo: el código del Worker va en inglés (`tests-js/english-code.test.js`), sin caracteres no ASCII en código y comentarios.
- El cuerpo depende de «hoy» en Madrid (`today`, concierto pasado/futuro) y de los datos generados (`data-index.generated.js`). Un ETag calculado sobre el cuerpo cubre ambos casos: «versionada» = cambia cuando cambian datos o día.

## Diseño
1. `ok()` pasa a ser `async` y recibe `request`, `body`. Serializa una vez el JSON, calcula el ETag y decide 200/304/HEAD.
2. ETag: `"<hex>"` fuerte, los primeros 16 hex (64 bits) de SHA-256 del texto JSON, con `crypto.subtle.digest` (disponible en Workers y en Node 20+, versión en `.nvmrc`). Valor: `"` + hex + `"`.
3. Cabecera de caché (constante exportable `CACHE_CONTROL`): `public, max-age=60, s-maxage=600, stale-while-revalidate=86400`.
   - `max-age=60` para el navegador (antes 300): tras un alta o un cambio de día se ve pronto, y con ETag la revalidación es barata.
   - `s-maxage=600` para el borde; SWR de un día para servir viejo mientras se refresca.
   - Se justifica el `s-maxage` corto por el cambio de «hoy» a medianoche de Madrid: el cuerpo cambia y el ETag con él.
4. Comparación `If-None-Match`: separar por comas, recortar espacios, aceptar `*`, y comparar tolerando prefijo débil `W/` (comparación débil, RFC 9110). Si coincide: `304`, sin cuerpo, con `etag`, `cache-control`, `x-content-type-options` y sin `content-type` obligatorio (se puede mantener).
5. Siempre en 200 y 304: `etag`, `cache-control`, `vary: Accept-Encoding` no hace falta (lo gestiona Cloudflare), no añadir `vary` extra. HEAD: 200 o 304 con las mismas cabeceras y sin cuerpo.
6. Rutas `/api/*` no encontradas, 400, 404 y 405: sin ETag ni `cache-control` (no cachear errores en el borde).
7. Assets y SPA (`env.ASSETS`): no se tocan; Cloudflare ya les pone ETag.
8. Documentar en el comentario de cabecera de `worker/index.js` y en la sección Estructura de `CLAUDE.md` (una línea: ETag/304, `s-maxage`, SWR).

## Pasos (cada uno verificable)
1. Añadir en `worker/index.js` el helper `etagOf(text)` y `matchesEtag(header, etag)` (puros; exportar para test) y la constante `CACHE_CONTROL`. Verificar con tests unitarios del paso 4.
2. Reescribir `ok()` como async y hacer `await ok(...)` en todas sus llamadas (`concerts`, `bandDetail`, `/api/bands`, `/api/styles`, `related`). `concerts` y `bandDetail` ya son async: devolver `ok(...)` directamente es válido.
3. Actualizar los 3 asserts del valor antiguo de `cache-control` en `tests-js/worker.test.js` y `tests-js/worker-api.test.js`.
4. Crear `tests-js/worker-cache.test.js` (ver casos).
5. `npm test` y `python3 -m pytest -q` en verde; `npm run build`.
6. Comprobar a mano con `npm run dev` (`curl -i` y luego `curl -i -H 'If-None-Match: <etag>'`): 200 con etag y 304 después.
7. Actualizar `CLAUDE.md` (una línea en `worker/`).

## Tests (vitest, `tests-js/worker-cache.test.js`; usan `handle` con `now` y repositorio inyectados, `createRepository` con fixtures)
- Cada endpoint 200 (`/api/concerts`, `/api/bands`, `/api/bands/:slug`, `/api/bands/:slug/related`, `/api/styles`) lleva `etag` con formato `"[0-9a-f]{16}"` y `cache-control` exacto con `s-maxage` y `stale-while-revalidate`.
- Determinismo: dos peticiones iguales con el mismo `now` dan el mismo ETag.
- Cambia con los datos: otro repositorio con un concierto más (o un grupo más) da otro ETag en `/api/concerts`.
- Cambia con el día: mismo repositorio, `now` en otro día de Madrid, donde el cuerpo difiere (un concierto pasa a pasado) => ETag distinto. Mismo día, hora distinta (p. ej. 08:00 y 20:00 Madrid) => ETag igual.
- Distinto por URL: `?band=a` y `?band=b` dan ETag distinto; `/api/bands` y `/api/styles` distinto.
- 304: `If-None-Match` igual al ETag devuelve 304, cuerpo vacío, con `etag` y `cache-control` iguales.
- 200 si no coincide: `If-None-Match: "otro"` devuelve 200 con cuerpo.
- Variantes: `W/"..."` coincide; lista `"x", "<etag>"` coincide; `*` coincide.
- HEAD: 200 sin cuerpo con etag; HEAD con `If-None-Match` correcto da 304.
- Errores sin caché: 404 de `/api/bands/desconocido`, 404 de `/api/nada`, 400 de fecha inválida y 405 de POST no llevan `etag` ni `cache-control`; POST con `If-None-Match` sigue dando 405.
- Unitarios de `matchesEtag` (null, vacío, mal formado) y `etagOf` (estable, 16 hex).
- Los tests existentes (`worker.test.js`, `worker-api.test.js`, `worker-architecture.test.js`, `english-code.test.js`) siguen verdes con el nuevo valor.

## Datos externos
No hacen falta; el investigador no interviene.

## Riesgos y dudas abiertas
- Staleness en el borde: hasta 10 min (s-maxage) más SWR de 1 día tras un despliegue con datos nuevos. Si es inaceptable, bajar el SWR a 3600 o purgar en el despliegue (fuera de alcance). Decisión del orquestador/usuario.
- Cloudflare recomprime y puede convertir un ETag fuerte en débil; por eso la comparación tolera `W/`.
- La caché del borde de Cloudflare solo actúa con rutas del Worker si se usa `caches.default` o una Cache Rule; este plan solo emite cabeceras correctas y validadores. Usar `caches.default` queda como mejora posterior (no se pide en los criterios).
- Cambiar `max-age` de 300 a 60 es un cambio de comportamiento; si se prefiere conservar 300, solo hay que ajustar la constante y los tests.
- Calcular SHA-256 en cada petición es barato (cuerpos pequeños); sin riesgo de CPU apreciable.
- BOLO-15 (PR #11) no se reutiliza: se parte del código actual; no se recupera su rama.
