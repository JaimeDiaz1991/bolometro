# Plan BOLO-37: spike D1 detrás de repository

## Objetivo
Entregar un informe con recomendación (docs/spike-d1.md) sobre migrar los datos a Cloudflare D1, más un esquema SQL ilustrativo, sin cambiar el comportamiento del Worker.

## Pasos
1. Medir el volumen actual: nº de grupos (4), conciertos, estilos, bytes de `data/` y de `worker/data-index.generated.js` (`wc -c`, `jq`). Verificable: cifras en el informe §1.
2. Proyectar volumen: supuestos explícitos (p. ej. 50 / 500 / 5.000 grupos, ~8 conciertos por grupo, ~1 KB por grupo con conciertos). Calcular tamaño del bundle y filas. Verificable: tabla en §1.
3. Redactar límites y precios de D1 free tier (filas leídas/escritas por día, almacenamiento total, tamaño de bundle del Worker, 1 MB por fila). Sin internet: citar de memoria con la fecha y marcar «verificar en developers.cloudflare.com/d1/platform/pricing y /workers/platform/limits antes de decidir».
4. Escribir `worker/d1/schema.sql` (no usado en runtime). Tablas: `styles(slug PK, parent, name_es, name_en)`, `bands(slug PK, name, updated_on)`, `band_styles(band_slug, style_slug, is_primary)`, `band_sources(band_slug, url)`, `concerts(id PK, band_slug, date, time, doors, city, venue, ticket_url, source, checked_on)`, `concert_confirmations(concert_id, url)`. Índices en `concerts(date)`, `concerts(band_slug, date)`, `band_styles(style_slug)`. Comentario de cabecera: «ilustrativo, no se ejecuta».
5. Test mínimo `tests-js/d1-schema.test.js`: lee el SQL, comprueba con regex que contiene los `CREATE TABLE` esperados y los índices, que cada `CREATE TABLE` cierra paréntesis (balance) y que no hay `DROP`. No debe importar nada de `worker/index.js` ni del runtime. Comprobar `tests-js/worker-architecture.test.js` y `english-code.test.js` por si restringen archivos nuevos o idioma (comentarios y código en inglés; el informe en español).
6. Redactar `docs/spike-d1.md` (español) con: contexto, volumen actual y proyectado, límites y precios, pros/contras (D1: consultas SQL, escritura sin redeploy, más grupos; contras: latencia y cuota de lecturas, complejidad, perder el bundle estático sin I/O, ETag/caché, tests con D1 local/miniflare, orden de despliegue de migraciones, pipeline de datos JSON en git como fuente de verdad), esquema (enlace a schema.sql), estrategia de migración, recomendación y umbral.
7. Estrategia de migración (en el informe): mantener `data/*.json` como fuente de verdad en git; script que genera SQL de seed (análogo a `build-data-index.mjs`); `createRepository` ya es async, así que se añade `createD1Repository(env.DB)` con el mismo contrato (listBands, getBand, listConcerts, listStyles, related); despliegue en fases: (a) doble implementación tras flag, (b) tests de contrato compartidos que corren sobre ambas, (c) cambio de `defaultRepository` y retirada del bundle. Nota: `related.js` y `hasStyle` operan en memoria; en D1 conviene cargar bands+styles de una vez o reescribir en SQL. `seo.js`/sitemap también usan repository.
8. Recomendación con umbral claro (propuesta a validar con las cifras del paso 2): NO migrar ahora. Migrar cuando se cumpla alguna: más de ~200 grupos o bundle de datos > ~1 MB comprimido, o necesidad de edición de datos sin redeploy, o más de ~30 s de build/deploy atribuibles a datos. Hasta entonces, el bundle es más rápido, más barato y más simple.
9. Ejecutar `npm test` y `python3 -m pytest -q` para comprobar que nada se rompe.

## Tests
- Nuevo: `tests-js/d1-schema.test.js` (tablas e índices esperados, sin DROP).
- Existentes sin cambios: `repository.test.js`, `worker-*.test.js`, `build-data-index.test.js`, `english-code.test.js`, `worker-architecture.test.js` deben seguir en verde.

## Datos de internet
No hacen falta; el investigador no interviene. Los límites de D1 se citan de memoria con aviso de verificación.

## Riesgos y dudas
- Cifras de precios y límites de D1 pueden haber cambiado: marcarlas como a verificar.
- `english-code.test.js` puede exigir código/comentarios en inglés también en `.sql` y `.js` nuevos; el informe en `docs/` va en español.
- `worker-architecture.test.js` puede prohibir archivos nuevos en `worker/`; comprobar antes de crear `worker/d1/`. Si falla, mover el esquema a `docs/` o ajustar el test.
- No añadir binding `d1_databases` a `wrangler.jsonc`: cambiaría el despliegue.
- Las proyecciones son supuestos, no medidas.
