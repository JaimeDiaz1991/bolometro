# Plan BOLO-42: capa de persistencia local de favoritos

## Objetivo
Crear `web/src/favorites-store.js` (`favoritesStore`: getAll, isFavorite, add, remove, toggle, subscribe) con formato versionado `{ version: 2, bands: [{ id, addedAt }] }`, migración desde `{ v:1, slugs }`, fallback en memoria y sync entre pestañas, sin romper a los consumidores actuales.

## Decisión
Crear módulo nuevo y convertir `web/src/favorites.js` en un adaptador fino sobre él. Así `app.js`, `main.js`, `render.js`, `favorite-button.js` y `favorites-view.js` no cambian. Conservan `list/has/add/remove/toggle/status/subscribe/prune` y los exports `createFavorites`, `favorites`, `KEY`, `MAX_FAVORITES` y `parseStored`. `id` = slug (mismo patrón `^[a-z0-9-]+$`, tope 200).

Clave de almacenamiento: se mantiene `bolometro.favorites.v1`. El formato se detecta por forma, no por la clave. Con la misma clave los eventos `storage` y la migración no se duplican, y una pestaña antigua abierta no pierde datos al leer. Si la pestaña antigua escribe `{v:1}` encima, la nueva lo migra al leerlo.

## Pasos
1. Crear `web/src/favorites-store.js` con `createFavoritesStore({ storage, target, now })` y la instancia compartida `favoritesStore`.
   - Constantes: `STORAGE_KEY`, `CURRENT_VERSION = 2`, `MAX_FAVORITES`.
   - `parseStored(text)` devuelve `{ bands, migrated }`.
     - Valida `id` (patrón), `addedAt` (ISO o número; si es inválido usa `now`), y descarta duplicados y entradas basura.
     - Corrupto o de versión futura desconocida: lista vacía, sin lanzar excepción.
   - Migración v1 `{v:1, slugs}` a v2, con `addedAt = now`. Tras migrar se reescribe en v2 (best effort). Hay una tabla `migrations[version]` para versiones futuras.
   - `getAll()` devuelve copia `[{id, addedAt}]`. `isFavorite(id)`, `add(id)`, `remove(id)` y `toggle(id)` devuelven `{ ok, favorite }`. `add` es idempotente.
   - `subscribe(fn)` devuelve la función de baja.
   - `status()` devuelve `"ok"` o `"error"`. `error` indica que `localStorage` no está disponible o que `setItem` ha fallado (cuota o modo privado). En ese caso los datos siguen en memoria.
   - Listener `storage` (key === KEY o null): recarga y notifica.
   - `prune(knownIds)`: elimina IDs huérfanos. Una lista vacía o undefined no borra nada.
2. Reescribir `web/src/favorites.js` como adaptador: `createFavorites` envuelve `createFavoritesStore` y mapea `list()` a `getAll().map(b => b.id)`, y `has` a `isFavorite`. Se mantiene `parseStored(text)` devolviendo un array de slugs, por compatibilidad. Reexporta `favoritesStore`.
3. Revisar que `app.js` y `main.js` siguen llamando a `prune` con los slugs de `/api/bands` solo cuando la respuesta es correcta y no está vacía. Solo se toca si hace falta.
4. Tests:
   - Nuevo `tests-js/favorites-store.test.js`.
   - Actualizar `tests-js/favorites.test.js`: el test «versioned key and format» pasa a esperar `{version:2, bands:[{id, addedAt}]}`. El resto debe pasar sin cambios.
5. Documentar en `docs/favoritos-decisiones.md` (sección breve): formato v2, migración y `status`. Actualizar la línea de Favoritos en `CLAUDE.md` con `favorites-store.js`.
6. Verificación: `npm test`, `npm run build` y `python3 -m pytest -q`.

## Tests que lo demuestran (`favorites-store.test.js`)
- Añadir: aparece en `getAll`, con `addedAt` válido y persistido en formato v2.
- Quitar: desaparece, y `remove` de un ID inexistente es no-op.
- Duplicados: `add` doble y entradas duplicadas en el almacenamiento leen una sola vez.
- Corrupto: `{broken`, `null`, `[]`, `bands` no array, versión desconocida y entradas inválidas. Dan lista vacía o limpia, sin excepción.
- Almacenamiento no disponible: `storage=null`, `getItem` que lanza y `setItem` que lanza (cuota). `status()` es `"error"`, el estado se conserva en memoria y `ok:false`.
- Migración: `{v:1, slugs}` pasa a v2 conservando el orden y reescribe. Una v2 válida no se toca.
- Sync entre pestañas: evento `storage` con key propia o null recarga y notifica; con otra key se ignora.
- `subscribe`/baja, `toggle`, tope de 200, `prune` (huérfanos fuera, lista vacía no borra).
- Regresión: se mantienen `favorite-button`, `favorites-view` y `app-routes` tests.

## Datos reales
No hacen falta; no interviene el investigador.

## Riesgos y dudas
- Una pestaña con código antiguo (v1) que escriba sobre datos v2 los degrada a `{v:1}`. Se mitiga migrándolos al leer. No se pierde información, salvo `addedAt`.
- `addedAt` de los migrados es la fecha de migración (no hay dato real). Se documenta.
- Los datos v2 leídos por un build antiguo (v1) se verían como corruptos y se reiniciarían. Es aceptable, ya que el despliegue es único.
- Mantener `status` y `prune` en el store (más allá de la API pedida) es deliberado: los consumidores los usan.
