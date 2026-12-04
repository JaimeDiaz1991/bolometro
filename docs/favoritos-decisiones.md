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
Eventos locales y anónimos (`EVENTS` en `analytics.js`); se emiten como `CustomEvent` `bolometro:analytics` en `document` y al hook opcional `window.bolometroAnalytics`. No se envía nada a ningún sitio.

| Ticket | Implementado | Dónde se emite |
|---|---|---|
| `favorite_added` | `favorite_add` | `favorite-button.js` |
| `favorite_removed` | `favorite_remove` | `favorite-button.js` |
| `favorite_undo` | `favorite_undo` | `favorite-button.js` |
| `favorites_filter_toggled` | `favorites_filter_toggle` | `render.js` |
| `favorites_page_viewed` | `favorites_view` | `app.js` |

- `favorites_view` y `favorites_filter_toggle` se emiten sin `source`; los demás eventos sí lo llevan.
- Propiedad permitida: solo `source`, uno de `SOURCES` = `band`, `concert`, `directory`, `favorites`.
- Divergencia con el ticket: NO se envía `band_id`/slug. Un slug por usuario es un perfil de gustos y puede reidentificarse aunque no haya cuenta. Alternativa válida, fuera de alcance: agregados por grupo solo en servidor y con consentimiento.
- Opcional: nº de favoritos en cubos (0, 1-5, 6-20, 21+). No implementado.
- Se mantienen los nombres implementados para no migrar nada; esta tabla da las equivalencias.

## 9. Privacidad
Texto propuesto, **pendiente de confirmación por legal/privacidad** (un agente no puede darla por hecha):

> Los favoritos se guardan únicamente en tu navegador (almacenamiento local, `bolometro.favorites.v1`). No usamos cookies para ello, no se envían a nuestros servidores, no hace falta cuenta y no se asocian a ningún identificador. Puedes borrarlos quitando los grupos o limpiando los datos del sitio.

Segunda clave local (BOLO-46): `bolometro.favorites-notice.v1` (valor `"1"`) recuerda que ya se mostró el aviso de almacenamiento local; también es funcional y se borra al limpiar los datos del sitio (el aviso reaparecería). Texto completo para la política: `docs/privacidad-favoritos.md`. La validación legal sigue **pendiente**.

Texto de la interfaz actual (`favoritesStorageNote`, es): «Los favoritos se guardan en este dispositivo y navegador.»

Planteamiento: el almacenamiento es funcional estricto, iniciado por el usuario. Si en el futuro se envía la lista a la API (`?bands=`), hay que revisar este texto y la política de logs.

## 10. Decisiones abiertas
- Aprobación de producto/UX/desarrollo y validación legal/privacidad (no la puede dar un agente; confirmar en Jira).
- Mantener los nombres divergentes con el ticket (clave, estructura, eventos): recomendado sí, para no migrar datos de usuarios reales.
- Validación legal/privacidad de `docs/privacidad-favoritos.md` (pendiente, la da una persona).
- Página `/privacy` (no creada en BOLO-46: tocaría router, `run_worker_first`, sitemap y SEO; ticket aparte).
- Política de alias de slugs.
- Cuándo implementar `?bands=` y el uso de cubos de nº de favoritos.

Diseño visual: `docs/favoritos-diseno.md`.

## 11. Persistencia por navegador (BOLO-46)
**No verificado en este entorno**: lo siguiente sale de documentación pública (WebKit, MDN) y no de pruebas reales.
- Safari con ITP puede borrar los datos de scripts (localStorage incluido) de un sitio sin interacción del usuario tras 7 días de uso del navegador. No aplica a una web añadida a la pantalla de inicio (cuenta aparte).
- Safari y Firefox en modo privado: almacenamiento efímero o, en versiones antiguas, cuota 0 (`setItem` lanza). La app lo trata como fallo de guardado.
- Chrome puede expulsar datos «best effort» bajo presión de disco.
- Mitigaciones: aviso de «guardado en este dispositivo» (una vez), aviso de «solo durarán esta sesión» si falla el guardado. Descartado por ahora `navigator.storage.persist()` (heurística y prompt distintos por navegador). Mejora futura: exportar/importar la lista.
- **Pendiente de prueba manual en Safari real** (ITP a 7 días, modo privado). No se puede probar en CI.
- Analítica: no se añade evento `favorites_notice_shown` (sin requisito en el ticket).
