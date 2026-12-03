# Plan BOLO-15: caché de borde versionada para GET/HEAD /api/concerts

## Objetivo
Servir `/api/concerts` con ETag/304, cabeceras `cache-control` ajustadas a la medianoche de Madrid y copia en la Cache API de borde (`caches.default`) cuya clave cambia con los datos y con el día, sin dependencias nuevas.

## Estado actual (leído)
- `worker/concerts.js`: funciones puras `isHttps`, `todayInMadrid(now)`, `upcoming`, `concertsResponse(data, today)`.
- `worker/index.js`: `handle(request, env, { now, data })`; para GET/HEAD calcula el cuerpo y responde `cache-control: public, max-age=300`; 405 con `allow: GET, HEAD`; otras rutas `/api/*` dan 404; el resto va a `env.ASSETS`. `export default { fetch(request, env) }` no recibe `ctx`.
- Tests existentes: `tests-js/concerts.test.js` (upcoming, todayInMadrid, isHttps, concertsResponse) y `tests-js/worker.test.js` (usa `handle` con `now` y `data` inyectados; hay un test que espera `cache-control` exactamente `public, max-age=300`, que habrá que actualizar).
- Nota para el programador: el planificador no pudo ejecutar `git show f18f926` (sin shell). Hay que leer esa implementación de referencia y adaptar sus nombres en español a los actuales en inglés (`concertsResponse`, `todayInMadrid`, `upcoming`, ruta `/api/concerts`, no `/api/conciertos`).

## Pasos
1. Leer `git show f18f926` y mapear sus nombres a los actuales. Verificable: lista de equivalencias en `notas/resultado.md`.
2. En `worker/concerts.js` (lógica pura, sin APIs del runtime salvo `crypto.subtle` donde haga falta):
   - `secondsUntilMadridMidnight(now)`: segundos hasta la próxima medianoche de Madrid. Debe ser correcta en días de 23h y 25h. Calcularla con `Intl` (hora, minuto y segundo locales de Madrid) o localizando el instante de la siguiente medianoche local. No restar de 86400 de forma fija. Mínimo 1 para no emitir 0.
   - `cacheTtl(now)` devuelve `{ sMaxAge, maxAge }` con `sMaxAge = min(86400, segundosHastaMedianoche)` y `maxAge = min(300, sMaxAge)`.
   - `sha256Hex32(text)`: SHA-256 con `crypto.subtle.digest`, hex, primeros 32 caracteres.
3. En `worker/index.js`, ruta GET/HEAD de `/api/concerts`:
   - `today = todayInMadrid(now)`; clave de caché = `https://<host>/api/concerts?v=<hash32(JSON.stringify(data))>&d=<today>` como `Request` GET (sin la query del cliente, para que no fragmente). El hash se calcula sobre los datos de entrada, no sobre el cuerpo.
   - Opciones de `handle`: `{ now, data, cache = globalThis.caches?.default, ctx }`. `ctx.waitUntil` opcional (si no hay, `await` directo del put o ignorar).
   - `export default { fetch(request, env, ctx) { return handle(request, env, { ctx }); } }`.
   - Flujo: intentar `cache.match(key)` dentro de try/catch. Si hay copia con cabecera `etag`, usarla (cuerpo y etag). Si no hay copia, o falla `match`, o la copia no tiene `etag`, construir el cuerpo con `concertsResponse`, calcular `etag = "<sha256Hex32(cuerpo)>"` entre comillas, y guardar con `put` dentro de try/catch vía `ctx.waitUntil` (la copia lleva `cache-control: public, s-maxage=<sMaxAge>` y `etag`, y no se guarda si el cuerpo es de HEAD).
   - Cualquier fallo de `match` o `put` (lanzan o rechazan) o copia sin etag: responder 200 con el cuerpo recalculado, sin error.
   - Respuesta al cliente: `cache-control: public, max-age=<maxAge>, s-maxage=<sMaxAge>, stale-while-revalidate=300`, `etag`, `content-type`, `x-content-type-options: nosniff`.
   - `If-None-Match`: parsear lista separada por comas, `*`, comparación débil (ignorar prefijo `W/`), tolerar `null`/vacío. Si coincide, 304 sin cuerpo con `etag` y `cache-control` (y nosniff). Para HEAD el 304 aplica igual.
   - HEAD: 200 con las mismas cabeceras y sin cuerpo (etag calculado del cuerpo igualmente).
   - 405 y 404 sin cambios (sin cache-control ni etag).
4. Actualizar el test existente de `cache-control` y añadir los tests de abajo. Verificable: `npm test` en verde.
5. Documentación: una línea en `CLAUDE.md` (abajo) y una nota en `notas/resultado.md` con la limitación de `*.workers.dev`.
6. Comprobar que `wrangler.jsonc`, `package.json` (dependencias) y `VERSION` no cambian: `git diff --stat`.

## Tests que demostrarán que funciona
En `tests-js/concerts.test.js`:
- `secondsUntilMadridMidnight`: a las 12:00 de Madrid devuelve 43200; a las 23:59:50 devuelve 10; en el día de cambio a horario de verano (2027-03-28, 23h) desde las 00:00 locales devuelve 82800; en el de vuelta a invierno (2026-10-25, 25h) desde las 00:00 locales devuelve 90000 (con `now` en UTC equivalente).
- `cacheTtl`: `sMaxAge` y `maxAge` cuando faltan 10 s (ambos 10), 200 s (s=200, max=200), y muchas horas (s=min(86400,...), max=300).
- `sha256Hex32`: longitud 32, solo hex, determinista, distinto para entradas distintas.

En `tests-js/worker.test.js`, con una Cache API falsa (`Map` con `match`/`put`) inyectada por `cache` y `ctx = { waitUntil: vi.fn() }`:
- La clave cambia con la fecha (mismo dato, otro día) y con el hash (mismos días, datos distintos); misma fecha y datos reutilizan clave.
- Miss: 200, se llama a `put` vía `waitUntil`, la copia guardada lleva `cache-control` que empieza por `public, s-maxage=` y `etag`. Hit: se sirve sin recalcular y con el mismo etag.
- ETag igual al hash del cuerpo servido (`GET` dos veces igual; cambia si cambian los datos).
- 304 con `If-None-Match`: etag exacto, `W/"..."`, lista con otros valores, `*`; sin cuerpo y con `etag`. Valor distinto da 200. Cabecera ausente o vacía da 200.
- HEAD: 200, sin cuerpo, mismo `etag` y `cache-control` que GET; HEAD + `If-None-Match` da 304; HEAD no guarda cuerpo en caché.
- Cabeceras: `max-age`, `s-maxage` y `stale-while-revalidate=300` correctos con un `now` concreto (p. ej. 12:00 de Madrid da `max-age=300, s-maxage=43200`; 23:59:50 da `max-age=10, s-maxage=10`).
- Un concierto de ayer no sale pasada la medianoche de Madrid: a las 23:30Z (invierno) del día D ya es D+1 y el concierto de D no aparece; y con una copia cacheada del día D, la clave del día D+1 no la reutiliza.
- Cambios de hora: 23h y 25h como arriba, comprobadas también en la cabecera `s-maxage` de la respuesta.
- Caché que falla: `match` lanza, `put` lanza o rechaza, con `ctx.waitUntil` real: responde 200 con el cuerpo correcto y sin excepción no controlada.
- Copia sin `etag`: responde 200 con etag calculado a partir del cuerpo.
- Sin `cache` ni `caches` (entorno de test): sigue funcionando.
- 405 intacto (POST/PUT/DELETE: `allow`, sin `cache-control`, sin `etag`); 404 intacto.

## Datos de internet
No hacen falta. No interviene el `investigador`.

## Línea para CLAUDE.md (en «Estructura», viñeta de `worker/`)
Añadir a la descripción de `worker/`: «`/api/concerts` lleva ETag (hash del cuerpo) con 304 por `If-None-Match`, `s-maxage` hasta la medianoche de Madrid y copia en la Cache API con clave = hash de datos + fecha de Madrid; en `*.workers.dev` la Cache API no guarda, solo funcionan ETag/304 y cabeceras».

## Riesgos y dudas abiertas
- En `*.workers.dev` `caches.default` no guarda nada (`put` es un no-op); solo se aprovechan ETag/304 y cabeceras. Documentar; el efecto de la caché de borde solo se verá en un dominio propio. No se puede probar en local.
- `crypto.subtle` existe en Workers y en Node 20+ y vitest, pero comprobar la versión de `.nvmrc`.
- Cálculo de segundos hasta la medianoche con cambios de hora: probar contra los dos días especiales; evitar sumar 86400 a ciegas.
- `max-age` de hasta 300 s en el cliente puede mostrar datos con retraso respecto al cambio de día de hasta `max-age`; se acepta porque `max-age <= segundos hasta medianoche`.
- La clave incluye el host de la petición; sin query del cliente para evitar fragmentar la caché.
- El `ETag` de la copia en caché debe coincidir con el recalculado; si no hay etag en la copia se recalcula (no se confía).
- `If-None-Match` con `*` devuelve 304 siempre (el recurso existe).
- No se ha podido leer el commit de referencia desde este agente; el programador debe contrastarlo y respetar su comportamiento aprobado.
