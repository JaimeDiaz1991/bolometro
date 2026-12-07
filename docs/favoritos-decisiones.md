# Favoritos: decisiones (BOLO-40)

**Estado: propuesto, pendiente de revisión de producto/UX/desarrollo y de validación legal/privacidad.**
Nada de lo aquí escrito está aprobado todavía. Este documento reconcilia el ticket BOLO-40 con lo ya implementado en BOLO-39 y no cambia código de producto.

## 1. Contexto
Los favoritos son solo de cliente: sin login, sin servidor y sin cuenta. Código relevante:
`web/src/favorites.js` (almacén), `web/src/favorite-button.js`, `web/src/analytics.js` y `web/src/favorites-view.js` (ruta `/favorites`, noindex, fuera del sitemap).
Filtro «Solo favoritos» en la agenda: `?fav=1`.

## 2. Id estable
- El id es el `slug` (`^[a-z0-9-]+$`), clave de `repository.getBand` y de las URLs `/bands/:slug`.
- Regla: un slug publicado no se renombra. Si hiciera falta, se añade antes un mapa de alias `slug_antiguo -> slug_nuevo` (tarea futura, no implementada).

## 3. Almacenamiento
| Tema | Ticket | Implementado | Decisión propuesta |
|---|---|---|---|
| Clave | `bolometro:favorites` | `bolometro.favorites.v1` (`KEY`) | Mantener la implementada: la versión en la clave permite migrar sin leer datos viejos |
| Estructura | `{version:1,bands:[{id,addedAt}]}` | `{v:1,slugs:[...]}` | Mantener `{v:1,slugs}`. El orden del array es el de alta. `addedAt` se rechaza (minimización: nada lo usa). Si hiciera falta, migrar a v2 `bands:[{slug,addedAt}]` leyendo v1 |
| Lectura | - | `parseStored` tolerante: cualquier dato raro da lista vacía; slugs inválidos y duplicados se descartan; si hay más de 200 trunca en silencio (`slice(0, MAX_FAVORITES)`, sin aviso) | Confirmar; el truncado silencioso solo afecta a datos manipulados a mano, ya que `add` impide pasar de 200 |

### Migración
Un cambio de formato crea una clave nueva (`...v2`) y el código lee la v1 una vez para convertirla. No se borra la v1 hasta confirmar el guardado.

## 4. Límite y ordenación
- Límite: `MAX_FAVORITES = 200`. Al alcanzarlo, `add` devuelve `{ok:false, favorite:false}`. Se confirma: hay muchos menos grupos y evita cuota y URLs enormes en la API.
- Orden actual: el almacén guarda el orden de alta y `/favorites` lista los grupos en ese orden (`favorites-view.js` hace `slugs.map` sobre `favorites.list()`), no por nombre. El `localeCompare` solo está en `worker/repository.js` (orden de `/api/bands`). Los conciertos llegan ordenados por fecha desde el servidor.
- Decisión abierta / mejora: ordenar por nombre (`localeCompare` en `es`) en la vista `/favorites`. No implementado.

## 5. Fallo de localStorage
Si `localStorage` falta o lanza (cuota, modo privado), la lista vive en memoria durante la sesión, `status()` devuelve `"error"` y `/favorites` muestra un aviso (`favoritesSaveError`); al marcar o desmarcar también sale el toast de error (`showError` en `toast.js`, mismo texto `favoritesSaveError`). Sin cookies ni otro almacén. Confirmado.

## 6. Limpieza y multi-pestaña
- `prune(knownSlugs)` elimina slugs que ya no existen. Una lista vacía significa «desconocido» y no borra nada.
- Regla ya implementada en `app.js`: `if (bands?.length) favorites.prune(...)`, solo desde `/favorites` y solo si `/api/bands` devolvió una lista no vacía; ante un error de red no se poda.
- Multi-pestaña: el evento `storage` (clave `KEY` o `null`) recarga la lista y notifica. Requisito ya cumplido.

## 7. API (solo diseño, sin implementar)
1. `GET /api/concerts?bands=slug1,slug2`: filtro por lista, alternativa a `band=`. Separador coma; máximo 50 slugs (más: 400); slugs desconocidos se ignoran; vacío o ausente = sin filtro; si llegan `band` y `bands`, gana `bands`. La lista se normaliza (ordenar y quitar duplicados) para estabilizar URL, ETag y caché. `artist`/`sources` solo si resulta un único grupo.
2. `GET /api/bands?bands=slug1,slug2`: devuelve `{slug,name,styles}` solo de esos, ordenados por nombre; desconocidos ignorados. Sirve también para `prune`.
3. Repositorio: `listConcerts({from, band, bands, style})` y `listBands({slugs})`, async y compatibles con D1 (`WHERE slug IN (...)`, BOLO-37).
4. Privacidad y caché: al ser GET, la lista de favoritos viaja en la URL y puede quedar en logs de Cloudflare. Se descarta POST porque rompe ETag y caché de edge.
5. Decisión: aplazar la implementación. Hoy el front filtra en cliente (`?fav=1`) sobre `/api/concerts`; el contrato queda fijado para cuando el catálogo crezca.

## 8. Analítica
Eventos locales y anónimos (`EVENTS` en `analytics.js`); se emiten como `CustomEvent` `bolometro:analytics` en `document` y al hook opcional `window.bolometroAnalytics`. Esto es el comportamiento sin consentimiento. Con consentimiento explícito (opt-in) BOLO-47 envía eventos anónimos agregados: ver `docs/analitica-favoritos.md`.

| Ticket | Implementado | Dónde se emite |
|---|---|---|
| `favorite_added` | `favorite_add` | `favorite-button.js` |
| `favorite_removed` | `favorite_remove` | `favorite-button.js` |
| `favorite_undo` | `favorite_undo` | `favorite-button.js` |
| `favorites_filter_toggled` | `favorites_filter_toggle` | `render.js` |
| `favorites_page_viewed` | `favorites_view` | `app.js` |

- `favorites_view` y `favorites_filter_toggle` se emiten sin `source`; los demás eventos sí lo llevan.
- Propiedad permitida: solo `source`, uno de `SOURCES` = `band`, `concert`, `directory`, `favorites`.
- Actualización BOLO-47: con consentimiento SÍ se envía `band_id` (solo agregado por grupo en el servidor); sin consentimiento no se envía nada. Decisión original, superada:  NO se envía `band_id`/slug. Un slug por usuario es un perfil de gustos y puede reidentificarse aunque no haya cuenta. Alternativa válida, fuera de alcance: agregados por grupo solo en servidor y con consentimiento.
- Opcional: nº de favoritos en cubos (0, 1-5, 6-20, 21+). No implementado.
- Se mantienen los nombres implementados para no migrar nada; esta tabla da las equivalencias.

## 9. Privacidad
Texto propuesto, **pendiente de confirmación por legal/privacidad** (un agente no puede darla por hecha):

> Los favoritos se guardan únicamente en tu navegador (almacenamiento local, `bolometro.favorites.v1`). No usamos cookies para ello, no se envían a nuestros servidores, no hace falta cuenta y no se asocian a ningún identificador. Puedes borrarlos quitando los grupos o limpiando los datos del sitio.

Texto de la interfaz actual (`favoritesStorageNote`, es): «Los favoritos se guardan en este dispositivo y navegador.»

Planteamiento: el almacenamiento es funcional estricto, iniciado por el usuario. Si en el futuro se envía la lista a la API (`?bands=`), hay que revisar este texto y la política de logs.

## 10. Decisiones abiertas
- Aprobación de producto/UX/desarrollo y validación legal/privacidad (no la puede dar un agente; confirmar en Jira).
- Mantener los nombres divergentes con el ticket (clave, estructura, eventos): recomendado sí, para no migrar datos de usuarios reales.
- Política de alias de slugs.
- Validación legal/privacidad del envío de `band_id` con consentimiento (BOLO-47, `docs/analitica-favoritos.md`).
- Cuándo implementar `?bands=` y el uso de cubos de nº de favoritos.

Diseño visual: `docs/favoritos-diseno.md`.

## Pasar favoritos entre dispositivos (BOLO-76)

- Enlace compartible `/favorites?g=a,b` (y `/en/favorites?g=...`): solo lleva slugs públicos de grupos (máx. 200), nada personal. El Worker no cambia.
- Importación nunca silenciosa: la página muestra un aviso (`role=status`) con «Añadir a mis favoritos» y «Descartar». No se guarda nada hasta confirmar; se descartan los slugs que ya no existen en `/api/bands`; tras confirmar o descartar se quita `?g=` de la URL. Se fusiona con la lista actual (no destructivo).
- «Copiar enlace» (con respaldo a un campo de texto seleccionable), «Descargar copia (JSON)» (mismo formato `{ v: 1, slugs }` de localStorage) e «Importar copia» (máx. 10 KB; un archivo roto no modifica la lista). En iOS Safari la descarga puede abrirse en una pestaña.
- Sin eventos de analítica nuevos.
- Fuera de alcance: QR (exige un codificador propio o una librería revisada; ticket aparte) y sincronización con código en KV/D1 (rompe la política «solo cliente, sin login, sin datos en servidor»; necesita decisión de producto y revisión legal/privacidad, relacionado con BOLO-40 y BOLO-46).

## Persistencia local (BOLO-42)

- Módulo `web/src/favorites-store.js` (`favoritesStore`: getAll, isFavorite, add, addMany, remove, toggle, subscribe, status, prune). `web/src/favorites.js` es un adaptador por slugs sobre él.
- Formato v2: `{ "version": 2, "bands": [{ "id": "<slug>", "addedAt": "<ISO>" }] }`, con la misma clave `bolometro.favorites.v1` (el formato se detecta por su forma).
- Migración: `{ "v": 1, "slugs": [...] }` pasa a v2 al leer (orden conservado) y se reescribe. `addedAt` de los migrados es la fecha de migración (no hay dato real).
- Datos corruptos o de versión desconocida: lista vacía, sin excepción.
- `status()` es `"error"` si `localStorage` no está disponible o `setItem` falla; los datos siguen en memoria durante la sesión.

## Aviso y casos límite del almacenamiento (BOLO-46)

- Al primer favorito guardado se muestra una vez «Guardado en este dispositivo…»; se recuerda en `bolometro.favorites-notice.v1`. Si se borran los datos del navegador, vuelve a salir.
- Sin `localStorage` o con cuota llena, cada guardado fallido avisa de que los favoritos solo durarán la sesión (en realidad, mientras no se recargue la página: viven en memoria).
- `/privacidad` menciona este almacenamiento funcional. BOLO-40 sigue sin validación legal: el texto es una propuesta.

### Navegadores que limpian el almacenamiento

Según documentación pública de WebKit y MDN conocida al redactar; **no comprobado en navegadores reales**.

- Safari (ITP): borra el almacenamiento escribible por scripts, `localStorage` incluido, tras 7 días de uso de Safari sin interacción con el sitio. Las webs añadidas a la pantalla de inicio llevan su propio contador.
- Modo privado: el almacenamiento se descarta al cerrar la sesión privada, normalmente sin error al escribir, así que ahí **no se puede detectar** y no sale el aviso de sesión (solo el de primera vez). Safari antiguo (anterior a la 11) lanzaba error de cuota.
- Chrome y Firefox: pueden expulsar datos «best effort» si falta espacio en disco.
- Mitigaciones: el aviso y exportar/enlazar favoritos (BOLO-76). `navigator.storage.persist()` no se usa.

Comprobación manual pendiente: marcar un favorito en Safari, no visitar la web durante 7 días de uso y volver.
