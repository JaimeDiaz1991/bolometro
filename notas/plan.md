# Plan BOLO-43: Backend, filtrar conciertos y obtener grupos por lista de IDs

## Objetivo
`GET /api/concerts?bandIds=a,b` y `GET /api/bands?ids=a,b` consultan por lista de slugs enviada por el navegador (sin guardar nada en servidor), con validación, `notFound`, caché y OpenAPI.

## Confirmaciones del código
- No hay IDs numéricos: cada grupo tiene `slug` (`data/bands/*.json`, p.ej. `talco`), así que los "IDs" son slugs.
- No hay paginación en `/api/concerts` (no hay nada que respetar).
- `repository.listConcerts({from, band, style})` solo admite un `band`. `ok()` en `worker/index.js` ya da ETag, 304 y `s-maxage`; los errores vía `json()` no se cachean.
- Hoy `/api/bands` ignora query y devuelve `{bands:[{slug,name,styles}]}`.

## Decisiones
- Parseo común en función pura nueva `parseIds(raw)` en `worker/concerts.js`: separa por coma, `trim`, descarta vacíos finales, pasa a minúsculas, deduplica conservando el orden. Formato válido por slug: `/^[a-z0-9]+(-[a-z0-9]+)*$/`, máx. 64 caracteres. Máximo 100 IDs únicos. Inválido o excedido da 400 `{error: "..."}`.
- Parámetro presente pero vacío (`?bandIds=` o `?ids=`): lista vacía. En `/api/concerts` `bandIds` vacío devuelve `concerts: []` (el usuario sin favoritos no ve todo). En `/api/bands` `ids` vacío devuelve `bands: []`. Parámetro ausente: comportamiento actual.
- Si `bandIds` y `band` van juntos, se intersectan (`band` debe estar en la lista).
- El repositorio gana `listConcerts({..., bandIds})` (filtra por conjunto de slugs) y `getBands(ids)`. Así el cambio cabe en D1 sin tocar el Worker.
- `/api/concerts?bandIds=`: respuesta existente más `notFound: [slugs]` (solo cuando se envía `bandIds`). `artist`/`sources` solo si hay un único slug resuelto, igual que hoy con `band`. Respeta `style`, `city`, `from`, `to`.
- `/api/bands?ids=`: `{ bands: [{slug, name, styles, nextConcert: {date, time, city, venue, price, ticket_url} | null}], notFound: [...] }`. Orden: el de los IDs enviados. `nextConcert` sale del primer concierto de `listConcerts({from: today, band})` pasado por `sanitizeConcert` (https y price normalizados; `price` y `ticket_url` son null si no hay). Sin concierto futuro: `nextConcert: null`.
- La clave de caché ya es la URL; normalizar el orden no es necesario.

## Pasos
1. `worker/concerts.js`: añadir `parseIds` y `MAX_IDS = 100`. Test unitario: vacío, espacios, duplicados, mayúsculas, formato inválido (`a b`, `../x`, `a,,b`), 101 IDs.
2. `worker/repository.js`: `listConcerts` acepta `bandIds`; nuevo `getBands(ids)` que devuelve `{found, notFound}`. Tests en `tests-js/repository.test.js`.
3. `worker/index.js`: manejar `bandIds` en `concerts()` y `ids` en la ruta `/api/bands` (helper `bandsByIds`); actualizar el comentario de cabecera.
4. Crear `docs/openapi.yaml` (OpenAPI 3.1) con `/api/concerts`, `/api/bands`, `/api/bands/{slug}`, `/api/bands/{slug}/related`, `/api/styles`. Documentar `bandIds`, `ids`, `notFound`, 400/404/304, ETag y `Cache-Control`. Añadirlo a CLAUDE.md (Estructura) y al comentario del Worker.
5. Tests nuevos `tests-js/worker-band-ids.test.js` (repositorio inyectado como en `worker-api.test.js`, `NOW` fijo).
6. Ejecutar `npm test` y `python3 -m pytest -q`; comprobar que `worker-architecture.test.js` y `english-code.test.js` siguen pasando (código y comentarios en inglés).

## Tests que demuestran que funciona
- `bandIds` vacío: `concerts: []`; `ids` vacío: `bands: []`; ambos 200.
- Solo IDs inexistentes: 200, lista vacía, `notFound` con todos. Mezcla: `notFound` solo con los inexistentes.
- `bandIds=zeta` devuelve únicamente conciertos de `zeta`; con dos IDs, solo de esos dos y nunca de un tercero.
- Combinación con `city`, `from`, `to`, `style` y `band` (intersección).
- 101 IDs da 400; exactamente 100 da 200. Formato inválido da 400. Fecha inválida sigue dando 400.
- `/api/bands?ids=`: orden, `nextConcert` con fecha, ciudad, `price` y `ticket_url` (http sanitizado a null), `nextConcert: null` sin conciertos futuros, el pasado se ignora.
- ETag/304 con `If-None-Match`, `Cache-Control` con `s-maxage` en 200, y ausente en 400. HEAD sin cuerpo.
- `/api/bands` sin `ids` sigue igual (regresión).
- Test que parsea `docs/openapi.yaml` y comprueba que existen los paths y los parámetros `bandIds` e `ids` (si no hay librería YAML, validar con regex o añadir devDependency `yaml`).

## Datos de internet
No hacen falta; el investigador no interviene.

## Riesgos y dudas
- Que `bandIds` vacío devuelva lista vacía y no todos es una decisión mía; es coherente con favoritos, pero hay que confirmarlo.
- `/api/bands?ids=` añade `notFound` y `nextConcert`, cuya forma difiere del listado normal. Hay que decidir si el front lo consumirá (BOLO-39/41) y no romper `api.js`.
- Si falta una librería YAML, el test del OpenAPI será más superficial.
- Restricción de slug: comprobar que los 4 slugs actuales cumplen la regex. Acotar a 64 caracteres evita URLs enormes (100 IDs caben en una URL normal).
- No se hace push, merge ni se toca `VERSION` (lo hace el despachador).
