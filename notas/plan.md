# Plan BOLO-25: índice de datos en build y capa repository

## Objetivo
Que el Worker lea los grupos desde `worker/repository.js` (listBands, getBand, listConcerts, listStyles, related) alimentado por un índice generado en build, de modo que `worker/index.js` no mencione ningún grupo y la capa quede lista para sustituirse por D1.

## Estado actual (revisado)
- `worker/index.js` hace `import defaultData from "../data/bands/itaca-band.json"` (el acoplamiento a eliminar). `handle(request, env, { now, data })` permite inyectar datos.
- `worker/concerts.js` tiene la lógica pura (`concertsResponse(data, today)`, `upcoming`, sanitizado). Se reutiliza tal cual.
- `data/styles.json` (slug, name{es,en}, parent opcional) y `data/bands/<slug>.json` (slug, name, styles{primary,secondary}, concerts...) ya existen (BOLO-23/24).
- `wrangler.jsonc`: `main: worker/index.js`; wrangler empaqueta con esbuild, que NO soporta `import.meta.glob` (es solo de Vite; funcionaría en vitest pero no en `wrangler deploy`). Por tanto el índice se genera con un script Node, no con glob.
- `package.json`: scripts `test` (vitest), `build` (vite build), `dev`, `check:worker`. CI: `npm ci` -> `npm run build` -> `npx wrangler deploy`.
- `tests-js/worker.test.js` importa `../data/bands/itaca-band.json` directamente y usa `data` inyectado; el contrato de `/api/concerts` no debe cambiar.

## Decisión de diseño
- Script `scripts/build-data-index.mjs` (función exportada `buildIndex(dataDir)` + CLI) que lee `data/styles.json` y `data/bands/*.json` en orden alfabético y escribe `worker/data-index.generated.js` (`export const bands = [...]; export const styles = [...]`, JSON incrustado). Falla si el slug no coincide con el nombre del fichero o hay slugs duplicados.
- `worker/data-index.generated.js` va en `.gitignore` (artefacto); se regenera en `build`, `dev`, `check:worker` y antes de `test` (scripts `pretest`/`prebuild` o encadenado en `build`). Alternativa si se prefiere versionarlo: commitearlo y añadir un test que compruebe que está al día. Elegir la primera salvo que CI no lo permita.
- `worker/repository.js`: `createRepository({ bands, styles })` (síncrono internamente pero API **async** para poder migrar a D1 sin tocar a quien llama) y `defaultRepository` construido con el índice generado. Métodos:
  - `listBands()` -> resumen por grupo (slug, name, styles) ordenado por nombre.
  - `getBand(slug)` -> grupo completo o `null`.
  - `listConcerts({ from, band, style })` -> conciertos próximos de todos los grupos (cada uno con `band` slug/name), ordenados con `upcoming`; filtros opcionales.
  - `listStyles()` -> catálogo de estilos.
  - `related(slug)` -> otros grupos que comparten estilo principal/secundario o padre (ordenados por afinidad y luego nombre), sin incluir el propio.
- `worker/index.js`: sin imports de datos concretos; usa `env`/opción `repository` (por defecto `defaultRepository`). `GET /api/concerts` mantiene EXACTAMENTE su contrato actual. Mientras solo haya un grupo, como el endpoint no tiene parámetro de grupo, se resuelve sin nombrar ninguno: `listBands()` y, si hay uno, responder con ese; con varios, combinar conciertos de todos manteniendo las claves (`artist` pasa a ser el nombre si es uno solo; decisión mínima documentada: concatenar nombres con ", " no, mejor usar el único grupo y dejar abierto el multi-grupo a BOLO siguiente). Ver riesgos.

## Pasos
1. Crear `scripts/build-data-index.mjs` con `buildIndex` y CLI; generar `worker/data-index.generated.js`. Verificable: ejecutar y comprobar que contiene `itaca-band` y 16 estilos.
2. Añadir script npm `build:data` y encadenarlo: `pretest`, `prebuild`, `dev`, `check:worker` (`npm run build:data && ...`). Añadir el fichero generado a `.gitignore`. Verificable: `npm test` y `npm run build` desde un clon limpio.
3. Crear `worker/repository.js` con la API descrita (+ `createRepository` inyectable).
4. Refactorizar `worker/index.js`: quitar el import de Itaca, usar el repository (inyectable por opciones en `handle`). Mantener cabeceras, 405, 404 y delegación en ASSETS.
5. Adaptar `tests-js/worker.test.js` para inyectar `repository` creado con `createRepository` (datos de prueba) y usar el índice real solo en los tests "real data" (leyendo `data/bands/*.json` con `import.meta.glob` o fs en el test, no un grupo fijo).
6. Tests nuevos (abajo). 
7. Actualizar `CLAUDE.md`/`data/README.md` (estructura: índice generado, repository) con una nota breve.
8. Ejecutar `python3 -m pytest -q`, `npm test`, `npm run build` y `npm run check:worker` (el bundle de wrangler debe resolver el índice generado).

## Tests que demuestran que funciona
- `tests-js/build-data-index.test.js`: `buildIndex` sobre un directorio temporal (ordena, incluye estilos, rechaza slug != nombre de fichero, rechaza duplicados, JSON inválido); y el generado real contiene todos los `data/bands/*.json`.
- `tests-js/repository.test.js` con fixtures de 3 grupos: `listBands` ordenado, `getBand` existente/inexistente (`null`), `listConcerts` (filtra pasados, ordena, filtro por `band` y `style` incluyendo hijos de un estilo padre), `listStyles`, `related` (comparte estilo, excluye el propio, slug desconocido -> `[]`), y que los métodos devuelven promesas.
- `tests-js/worker.test.js` actualizado: mismo contrato de `/api/concerts` que hoy (claves exactas, HEAD, 405, 404, assets).
- Test de arquitectura: `worker/index.js` no contiene `itaca` (regex, insensible a mayúsculas) ni imports de `../data/`.
- `python3 -m pytest -q` sigue verde (datos sin cambios).

## Datos de internet
No hacen falta; `investigador` no interviene. Para probar multi-grupo se usan fixtures en los tests, sin añadir grupos reales a `data/`.

## Riesgos o dudas abiertas
- `import.meta.glob` no funciona bajo wrangler/esbuild: por eso se usa script generador. Si se quisiera glob, habría que pasar el Worker por Vite (fuera de alcance).
- Qué devuelve `/api/concerts` con varios grupos: el contrato actual es de un solo `artist`. Se mantiene para un grupo; el comportamiento multi-grupo (parámetro `?band=`/endpoints nuevos) queda para un ticket posterior. Confirmar con el orquestador si se prefiere añadir ya `GET /api/bands` (no pedido; no se añade).
- El fichero generado en `.gitignore` obliga a ejecutar `build:data` antes de tests y de `wrangler deploy`/CI; CI ya pasa por `npm run build` y `npm test`, pero hay que verificar que el job `deploy` ejecute `build` antes de `wrangler deploy` (lo hace hoy).
- La migración a D1 se prepara con API async y sin que el Worker conozca el formato de ficheros; el esquema D1 queda fuera de alcance.
