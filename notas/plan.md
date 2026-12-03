# Plan BOLO-27: algoritmo y endpoint de grupos relacionados

## Objetivo
Exponer `GET /api/bands/:slug/related` con una puntuación determinista (estilo principal/secundario + bonus por coincidir en ciudad en 90 días), top 5, apoyada en una función pura y testeada.

## Estado actual
- `worker/repository.js` ya tiene `related(slug)` con otra heurística (2·directo + 1·ancestro, sin límite, devuelve `{slug,name,styles}`). Lo usa `bandDetail` en `worker/index.js` (campo `related`).
- Estilos: `{slug, parent?}` en `data/styles.json`. Bandas: `styles:{primary, secondary[]}`, `concerts[{date,city,...}]`.
- Ruta `/api/bands/:slug` solo casa un segmento; `/api/bands/x/related` hoy da 404 genérico.

## Pasos
1. Crear `worker/related.js` (puro, sin I/O, sin conocer grupos):
   `scoreRelated(base, other, { today, windowDays = 90 }) -> { score, reasons }` y
   `rankRelated(base, others, { today, limit = 5, windowDays = 90 }) -> [{ band, score, reasons }]`.
   Puntuación (se suman, sin jerarquía de estilos padre/hijo; solo slugs literales):
   - +3 si `base.styles.primary === other.styles.primary`.
   - +2 si el principal de uno está en el secundario del otro (cada dirección cuenta una vez: máximo +4).
   - +1 por cada estilo secundario compartido (intersección de secundarios, sin duplicados).
   - Bonus ciudad: +1 si existe un concierto de `base` y uno de `other` en la misma ciudad (comparar con `normalizeText` de `concerts.js`: sin acentos/mayúsculas) con diferencia de fechas <= 90 días. Solo conciertos futuros (`date >= today`). Un único +1 por grupo (no por par de conciertos). Diferencia de días con `Date.UTC` sobre `YYYY-MM-DD`.
   - `reasons`: lista de cadenas estables (`"same_primary"`, `"primary_in_secondary"`, `"shared_secondary:<slug>"`, `"same_city:<city>"`) para depurar/tests.
   - Solo entran los de `score > 0`. Si solo hay bonus de ciudad sin ningún estilo en común, también entra (score 1) — decisión simple y documentada; alternativa: exigir al menos un punto de estilo (ver dudas).
2. Desempates (orden total determinista): score desc → nº de estilos compartidos desc (coincidencias de estilo, sin bonus) → nombre con `localeCompare(…, "es")` asc → slug asc. Nunca depender del orden de entrada ni de `Date.now()`; `today` se inyecta.
3. Excluir el propio grupo; tolerar `styles.secondary` ausente, `concerts` ausente, y slugs de estilos repetidos.
4. `worker/repository.js`: reescribir `related(slug, { today } = {})` para delegar en `rankRelated`; devuelve `[{slug,name,styles,score}]` (top 5) o `null` si el slug no existe (para poder distinguir 404; actualizar el único llamador). `today` por defecto `todayInMadrid()`. Eliminar la heurística antigua y el uso de `ancestors` en related (se mantiene para listConcerts).
5. `worker/index.js`:
   - Regex `^\/api\/bands\/([^/]+)\/related$` añadida a `known`; mismo manejo de 405 (GET/HEAD), `decodeURIComponent` con 404 si falla, `ok()` con cache 300.
   - Respuesta 200: `{ slug, related: [{ slug, name, styles, score, reasons }] }` (máx. 5; `[]` si nada). Sin concerts ni datos extra.
   - 404 `{error:"Not found"}` si el grupo no existe.
   - `bandDetail` pasa a usar `repository.related(slug, { today })` y mantiene `related` (mismo top 5, solo `{slug,name,styles}` para no romper el front; si es `null` ya se habrá devuelto 404 antes).
   - Actualizar el comentario de cabecera de rutas. No mencionar ningún grupo ni importar `../data/` (test de arquitectura).
6. Documentar la ruta y la fórmula en `data/README.md`/CLAUDE.md solo si ya hay sección de API (si no, basta el comentario de `index.js`).

## Tests (vitest, deterministas; `today` fijo "2026-12-03", sin red ni reloj)
- `tests-js/related.test.js` (función pura, fixtures propias, sin `data/`):
  1. mismo principal = 3.
  2. principal de A en secundarios de B = 2; cruzado en ambos sentidos = 4.
  3. un secundario compartido = 1; dos = 2; sin duplicar si repetido.
  4. suma de combinaciones (3 + 1 = 4, etc.).
  5. bonus ciudad: +1 con coincidencia a 90 días exactos; 0 a 91 días; ignora acentos/mayúsculas ("Málaga" = "malaga"); ignora conciertos pasados; solo +1 aunque haya varios pares.
  6. score 0 excluido; el propio grupo excluido.
  7. top 5 con 7 candidatos; orden por score desc.
  8. desempates: mismo score -> más estilos compartidos; luego nombre; luego slug; resultado idéntico al permutar la entrada (barajar array y comparar).
  9. campos ausentes (`secondary`, `concerts`) no rompen.
- `tests-js/repository.test.js`: actualizar el test `related` existente a la nueva fórmula; `related("nope")` -> `null`; límite 5.
- `tests-js/worker-api.test.js`: `/api/bands/alfa/related` 200 con forma `{slug, related:[{slug,name,styles,score,reasons}]}`, orden esperado, cabeceras (json, nosniff, cache); slug desconocido 404; `%E0` malformado 404; POST 405 con `allow`; HEAD sin cuerpo; `/api/bands/alfa/related/x` 404; el campo `related` de `/api/bands/:slug` sigue existiendo.
- Ejecutar `npm test` y `python3 -m pytest -q` (no deben cambiar los de Python).

## Datos de internet
No hacen falta. Hoy solo hay un grupo en `data/bands/` (itaca-band); los tests usan fixtures inyectadas con `createRepository`.

## Riesgos y dudas abiertas
- Cambio de comportamiento de `related` en `/api/bands/:slug` (antes sin tope y con jerarquía de estilos); el front (`web/src`) no lo consume según grep, pero el revisor debe confirmarlo.
- ¿Debe bastar el bonus de ciudad para aparecer sin afinidad de estilo? Se propone que sí (score 1); es una línea para cambiar si se prefiere exigir estilo.
- "90 días" interpretado como |diferencia| <= 90 entre fechas de conciertos futuros de ambos; no se comparan con la fecha de hoy.
- Con un único grupo en `data/`, la verificación real devuelve `[]`; la cobertura real la dan los tests con fixtures.
