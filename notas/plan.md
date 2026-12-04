# Plan BOLO-51: «Datos actualizados:» vacío en vistas agregadas

## Objetivo
La vista agregada (`/`, `/favorites`, `/styles/*`) debe mostrar una fecha de datos y fuentes reales (calculadas en el Worker), no pintar la etiqueta si no hay valor, y no confundirse con la fecha de despliegue del pie.

## Causa
- `worker/index.js` `concerts()` (l. 115-126): `updated_on`, `sources` y `artist` solo se rellenan si la respuesta es de un único grupo; en la vista agregada salen `null`/`[]`.
- `web/src/render.js` `sourcesFooter()` (l. 165) pinta siempre `t("dataUpdated", {date: view.updated})`, aunque `view.updated` sea `""` (`web/src/view.js` l. 67).
- `web/src/site-footer.js` pinta «Última actualización: <fecha de build>» (clave `updated`): dos rótulos casi iguales con significados distintos.

## Decisiones
1. `updated_on` agregado = el `updated_on` MÁS ANTIGUO de los grupos que aportan conciertos a la respuesta. Justificación: la etiqueta es una garantía («todo lo mostrado se revisó al menos en esta fecha»); el más reciente ocultaría datos viejos. Si no hay conciertos: `null`.
2. `sources` agregado = unión de las fuentes https de esos mismos grupos, sin duplicados, ordenada. Con un solo grupo el resultado es idéntico al actual (no regresión). Para no saturar la agenda, el front muestra en la vista agregada las fuentes dentro de un `<details>` (resumen «Fuentes (N)») si hay más de 5; con 5 o menos, lista plana como ahora.
3. `artist` sigue `null` en la agregada (es intencional: título por concierto vía `c.band.name`); no se cambia.
4. Dos fechas, dos significados, rótulos distintos:
   - Datos: «Datos revisados: {{date}}» / «Data checked: {{date}}» (cambia `dataUpdated`; se mantiene la clave).
   - Despliegue (pie): «Versión publicada el {{date}}» / «Site deployed: {{date}}» (cambia `updated`), junto a la versión.
   - Si `view.updated` es vacío no se pinta ese `<p>`.
5. Contrato: sin campos nuevos; solo cambia que `updated_on`/`sources` pasan a venir rellenos. Actualizar `docs/openapi.yaml` (descripción de `updated_on`, `sources` en `/api/concerts`) y la línea correspondiente de `CLAUDE.md` si procede.

## Pasos
1. `worker/index.js`: en `concerts()`, tras filtrar, obtener los slugs distintos de `result` (`c.band.slug`; comprobar en `worker/concerts.js` `sanitizeConcert` que lo expone) y cargar cada grupo con `repository.getBand`. Extraer una función pura (p. ej. `aggregateMeta(bands)` en `worker/concerts.js`) que devuelva `{ updated_on, sources }` (mínimo de fechas ISO válidas, unión de https). Para un único grupo mantener el comportamiento actual.
2. `web/src/render.js`: `sourcesFooter` solo pinta «Datos revisados» si `view.updated`; `<details>` si hay más de 5 fuentes; no añadir footer vacío si no hay nada.
3. `web/src/locales/es.json` y `en.json`: nuevos textos de `dataUpdated`, `updated` y (si aplica) `sourcesCount`.
4. `docs/openapi.yaml` y `CLAUDE.md`: reflejar semántica.
5. Verificar `npm test` y `python3 -m pytest -q`; revisar tests existentes que fijen el texto «Última actualización» o `updated_on: null` en agregada y actualizarlos.

## Tests
- Worker (vitest, `tests-js/`): `/api/concerts` sin filtros devuelve `updated_on` = mínimo de los grupos presentes y `sources` = unión sin duplicados, solo https; con `?style=` solo cuenta los grupos de ese estilo; con `bandIds` de 2 grupos agrega; con 1 grupo igual que antes; sin conciertos `updated_on: null` y `sources: []`; ETag/304 siguen funcionando. Test unitario de `aggregateMeta` (vacía, fechas inválidas ignoradas, http descartado).
- Front (happy-dom): `toViewModel`/`renderAgenda` con `updated: ""` no pinta «Datos revisados» ni deja `:` colgando; con valor lo pinta; más de 5 fuentes usa `<details>`. Test de `renderSiteFooter` con los nuevos rótulos (ES y EN) y que no coincidan textualmente con el de datos.
- Regresión: `/bands/:slug` sigue mostrando Fuentes y fecha.

## Datos externos
No hacen falta (el investigador no interviene).

## Riesgos / dudas
- Coste: una lectura `getBand` por grupo presente; con D1/índice generado es barato, pero conviene evitar N+1 si `repository` ofrece `getBands(ids)` (ya existe, úsalo).
- Cambiar los rótulos puede romper tests e2e de favoritos (`tests-js/favorites-*.test.js`) que busquen el texto; revisar.
- Producto: confirmar si basta el mínimo (más conservador) o se prefiere el más reciente; se propone el mínimo.
- `sitemap lastmod` no se toca.
