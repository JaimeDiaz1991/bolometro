# Plan BOLO-23: modelo de datos multi-grupo (slug, estilos, migración de Itaca Band)

## Objetivo
Pasar de un único `data/concerts-itaca-band.json` a un catálogo `data/styles.json` más un fichero por grupo `data/bands/<slug>.json`, migrando Itaca Band sin perder datos y sin cambiar el contrato de `GET /api/concerts`.

## Decisiones de diseño
- `data/styles.json`: `{"updated_on": "AAAA-MM-DD", "styles": [{"slug": "reggae", "name": {"es": "Reggae", "en": "Reggae"}, "parent": "..." (opcional)}]}`.
  Catálogo cerrado. Slugs kebab-case únicos. `parent` debe existir en el catálogo, no puede ser el propio slug y no puede haber ciclos.
  Estilos iniciales (con parent donde proceda): rock, pop, punk (parent rock), metal (rock), indie (rock), reggae, ska, cumbia, folk, hip-hop, electronica, jazz, blues, funk, flamenco, latin (padre de cumbia). Ajustar parents con criterio simple y documentarlo.
- `data/bands/<slug>.json`: `slug`, `name`, `styles {primary, secondary[]}`, `updated_on`, `sources`, `concerts`; opcionales `website` (https), `social` (objeto de claves cortas a URL https, p. ej. instagram), `description` (texto). Sin datos personales ni correos.
- Itaca: `slug: "itaca-band"`, `name: "Itaca Band"` (antes `artist`), primary `reggae`, secondary `["ska","cumbia"]`. Los conciertos se copian tal cual (`git mv` + edición de la raíz), sin tocar ningún campo de concierto.
- API sin cambios de contrato: `worker/concerts.js` `concertsResponse` sigue devolviendo `artist` (= `data.name`), `updated_on`, `today`, `sources`, `concerts`. El worker importa `../data/bands/itaca-band.json`. (Selección multi-grupo y endpoints nuevos quedan fuera de este ticket.)

## Pasos
1. Crear `data/styles.json` con el catálogo inicial. Verificable: carga con JSON válido y todos los parent existen.
2. `git mv data/concerts-itaca-band.json data/bands/itaca-band.json`; sustituir `artist` por `slug`, `name` y `styles`. Verificable: `git diff -M` solo toca la cabecera; mismos concerts (mismo número y contenido).
3. `src/concerts.py`: añadir `load_styles(path)` (valida catálogo: slug kebab-case, únicos, nombres es/en no vacíos, parent existente, sin ciclos) y `load_band(path, styles=None)` que valide la raíz: slug kebab-case `^[a-z0-9]+(-[a-z0-9]+)*$` e igual al nombre de archivo sin `.json`, `name` texto no vacío, `styles.primary` existente, `secondary` lista sin duplicados, existentes y sin repetir el primary, `website` https, `social` dict con URLs https, `description` texto, `updated_on` ISO, `sources` https. Reutilizar `_concert_from_dict` y las reglas actuales. Mantener `load_concerts` si sigue siendo útil para los tests existentes (o ser el núcleo de `load_band`); que `load_band` devuelva (metadata, concerts) como hoy.
4. `tests/test_concerts.py`: `DATA_FILES = sorted((ROOT/"data"/"bands").glob("*.json"))`; `METADATA` con `slug`, `name`, `styles`; `ROOT_KEYS` obligatorias `{slug,name,styles,updated_on,sources,concerts}` y opcionales `{website,social,description}` (clave desconocida rechazada); `test_data_files_have_english_names` -> comprobar slug == nombre de archivo. Tests nuevos (tmp_path) para cada regla del paso 3: slug mal formado, slug distinto del archivo, estilo inexistente, secondary duplicado, primary repetido en secondary, parent inexistente, ciclo, website/social no https, y tests de `styles.json` real. Test de migración: itaca-band tiene primary reggae, secondary ska y cumbia, y mantiene las mismas fechas de conciertos que `git show main:data/concerts-itaca-band.json` (o número fijo y fechas conocidas, para no depender de git).
5. `tests/test_project.py`: añadir `data/concerts-itaca-band.json` a la lista de rutas antiguas que no deben existir; revisar `test_no_spanish_data_files` (que no haya `data/conciertos-*.json` ni `data/concerts-*.json` sueltos); comprobar que existen `data/styles.json` y `data/bands/itaca-band.json`.
6. `worker/index.js`: cambiar el import a `../data/bands/itaca-band.json`. `worker/concerts.js`: `artist: data.name`. `tests-js/worker.test.js`: importar de la ruta nueva, `DATA` con `name` en lugar de `artist`, y `expect(body.artist).toBe(realData.name)`. Verificable: el test de contrato de claves de la respuesta sigue igual (`artist, concerts, sources, today, updated_on`).
7. `data/README.md`: documentar la estructura (`styles.json`, `bands/<slug>.json`), todos los campos de la raíz con obligatorios/opcionales, reglas de validación, ejemplo y la nota de que la API expone `name` como `artist`. Actualizar la mención «uno por artista: concerts-<artista>.json». Revisar si `CLAUDE.md`/otros docs mencionan la ruta antigua (el `grep` mostró solo `notas/resultado.md`, histórico: no tocar).
8. Ejecutar `python3 -m pytest -q`, `npm test`, `npm run build`. Buscar con grep que no quede ninguna referencia a `concerts-itaca-band`.

## Tests que lo demuestran
- pytest: validación de styles y bands (casos válidos e inválidos del paso 4), datos reales cargan, Itaca migrada, rutas antiguas ausentes.
- vitest: `tests-js/worker.test.js` (API con datos reales de la ruta nueva y contrato de claves intacto); el resto de tests-js no deben cambiar.

## Datos de internet
No hacen falta; no interviene el investigador. Es una migración de datos existentes. `website`/`social`/`description` de Itaca solo se añaden si ya constan en el repositorio (p. ej. la URL de `sources`); si no, se omiten (no inventar).

## Riesgos y dudas
- Cualquier otro consumidor de la clave `artist` en JSON (web, scripts, workflows de CI) puede romperse: grep de `artist` y de `data/` en `.github/`, `scripts/`, `web/`, `wrangler.jsonc` antes de dar por cerrado.
- Vite/wrangler importan JSON en el bundle: comprobar que `data/bands/` se resuelve bien en `npm run build`.
- `data/styles.json` queda en `data/` (no en `data/bands/`) para que el glob de bandas no lo trate como grupo.
- Definir la jerarquía de padres es subjetivo (p. ej. cumbia bajo `latin`); es solo un catálogo inicial ampliable.
- Validación cruzada de estilos requiere que `load_band` reciba el catálogo; acordar que por defecto lee `data/styles.json`.
