# Plan BOLO-40: decisiones de favoritos

## Objetivo
Escribir `docs/favoritos-decisiones.md` con las decisiones de requisitos, almacenamiento local, API, analítica y privacidad de favoritos, reconciliadas con lo que ya implementó BOLO-39 (sin cambiar código de producto).

## Estado real (BOLO-39) frente al ticket
| Tema | Ticket | Implementado | Decisión propuesta |
|---|---|---|---|
| Id estable | id | `slug` (`^[a-z0-9-]+$`), clave de `repository.getBand` y de las URLs | Confirmar el slug como id. Regla: un slug publicado no se renombra. Si hay que renombrar, se añade un mapa de alias slug_antiguo->slug_nuevo (tarea futura) |
| Clave | `bolometro:favorites` | `bolometro.favorites.v1` | Mantener la implementada: la versión en la clave permite migrar sin leer datos viejos |
| Estructura | `{version:1,bands:[{id,addedAt}]}` | `{v:1,slugs:[...]}` | Mantener `{v:1,slugs}`. El orden del array ya es el de alta. `addedAt` se rechaza (minimización, nada lo usa). Si se necesita, migrar a v2 con `bands:[{slug,addedAt}]` y leer v1 |
| Límite | por decidir | `MAX_FAVORITES=200`; al llegar, `add` devuelve `ok:false` | Confirmar 200 (hay muchos menos grupos que eso hoy; evita cuota y abuso de la URL de la API) |
| Ordenación | por decidir | orden de alta en el almacén; la vista ordena como el resto | Hoy: almacén y `/favorites` por orden de alta (`favorites-view.js`), conciertos por fecha desde el servidor; `localeCompare` solo en `/api/bands`. Mejora abierta: ordenar `/favorites` por nombre |
| Sin localStorage | por decidir | memoria de sesión, `status()==="error"`, aviso en UI | Confirmar: degradación a memoria y aviso, sin cookies ni otro almacén |
| Limpieza | por decidir | `prune(knownSlugs)`; lista vacía = desconocido | Confirmar. Añadir la regla de cuándo se llama: solo tras una respuesta correcta de `/api/bands` (nunca con error de red) |
| Multi-pestaña | no citado | evento `storage` | Documentarlo como requisito cumplido |
| Analítica | `favorite_added`, `favorite_removed`, `favorite_undo`, `favorites_filter_toggled`, `favorites_page_viewed` + `band_id`, origen, nº favoritos | `favorite_add`, `favorite_remove`, `favorite_undo`, `favorites_view`, `favorites_filter_toggle`; solo `source` (band/concert/directory/favorites) | Mantener los nombres implementados (tabla de equivalencias en el doc). Divergencia: NO enviar `band_id`/slug. Motivo: un slug por usuario es un perfil de gustos y, aunque no haya cuenta, se puede reidentificar. Alternativa válida: agregados por grupo solo en servidor, con consentimiento, fuera de alcance. El nº de favoritos se admite solo en cubos (0, 1-5, 6-20, 21+), propuesta opcional |

## Cambios de API propuestos (solo diseño, sin implementar)
1. `GET /api/concerts?bands=slug1,slug2` (filtro por lista; alternativa a `band=`). Separador coma; máx. 50 slugs, tras eso 400; slugs desconocidos se ignoran (no 404); vacío o ausente = sin filtro; si se dan `band` y `bands`, gana `bands`. Orden de la lista irrelevante: normalizar (ordenar y quitar duplicados) para que la URL y el ETag/caché sean estables. Los campos `artist`/`sources` solo si resulta un único grupo.
2. `GET /api/bands?bands=slug1,slug2` (grupos por ids): devuelve `{slug,name,styles}` solo de esos, mismo orden por nombre. Slugs desconocidos se ignoran. Sirve también para `prune` (comparar lo devuelto con lo guardado).
3. Repositorio: `listConcerts({from, band, bands, style})` y `listBands({slugs})`, ambos async y compatibles con D1 (`WHERE slug IN (...)`, BOLO-37).
4. Privacidad y caché: son GET, así que la lista de favoritos viaja en la URL y puede quedar en logs de Cloudflare. Hay que decirlo en el doc. Con el límite de URL (~50 slugs * ~30 caracteres) cabe de sobra. Alternativa descartada: POST (rompe ETag/caché de edge). Hoy no hace falta tocar nada: el front puede seguir filtrando en cliente con `?fav=1` sobre `/api/concerts` completo. Decisión: aplazar la implementación hasta que el catálogo sea grande, y dejar el contrato fijado.

## Pasos
1. Releer `web/src/favorites-view.js`, `web/src/analytics.js` y `docs/` para confirmar nombres y copy exactos (verificable: el doc cita archivos y constantes reales).
2. Crear `docs/favoritos-decisiones.md` con secciones: contexto, id estable, almacenamiento (estructura, clave, versión y migración), límite y ordenación, fallo de localStorage, limpieza, API, analítica (tabla ticket frente a implementado, con motivos), privacidad, decisiones abiertas y estado de aprobación.
3. Sección privacidad: localStorage es almacenamiento funcional estricto, sin cookies, sin envío al servidor, sin login ni identificadores; la analítica es local y anónima. Marcar como «pendiente de confirmación por legal/privacidad» (no puedo darla por hecha) y dar el texto exacto para validar. Si se envía la lista a la API (`?bands=`), hay que revisar el texto de privacidad.
4. Actualizar `CLAUDE.md` con una línea que enlace al doc (opcional, solo si el programador lo ve oportuno).

## Tests
No hay código de producto. Verificación: `python3 -m pytest -q` y `npm test` siguen en verde (no se tocan). Comprobar a mano que los nombres de claves, constantes y eventos del doc coinciden con el código (grep). Si se añade el doc a un test de enlaces/markdown, que pase.

## Datos del investigador
No hacen falta datos de internet. Opcional: nada.

## Riesgos y dudas
- Aprobación de legal/privacidad y de los criterios del ticket: no la puede dar un agente. El doc queda como «propuesto» y el orquestador o el usuario debe confirmarla en Jira.
- Divergencias de nombre con el ticket (clave, estructura, eventos): decidir si se mantienen (recomendado, evita migrar datos de usuarios reales) o se renombran.
- Renombrar un slug rompe favoritos guardados: falta política de alias.
- La limpieza (`prune`) con lista de la API caída podría borrar favoritos: ya se evita con la regla de lista vacía, pero hay que mantenerla.
- `?bands=` en URL: huella en logs, ver paso 4 de la API.
