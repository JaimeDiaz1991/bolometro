# Plan BOLO-46: Aviso de almacenamiento local y casos límite de favoritos

## Objetivo
Avisar una sola vez (y de forma persistente) de que los favoritos viven en este dispositivo, avisar con claridad cuando localStorage no está disponible, y dejar documentados privacidad y comportamiento en navegadores que purgan almacenamiento (Safari ITP).

## Estado actual (hallazgos)
- `favorite-button.js`: `noteShown` es una variable de módulo, así que el aviso reaparece en cada carga de página. Se concatena al toast «X añadido…» con el texto `favoritesStorageNote` («Los favoritos se guardan en este dispositivo y navegador.»), que no menciona la pérdida de datos.
- Fallo de guardado: `favorites.toggle` devuelve `ok:false`, sale `showError()` (`favoritesSaveError`) en cada clic y se pinta `fav-error`. El texto ya dice «solo mientras la página esté abierta»; el ticket pide «solo durarán esta sesión». `/favorites` ya muestra el aviso con `status()==="error"`.
- No hay política de privacidad ni de cookies en el repo (ni ruta, ni página, ni enlace en `site-footer.js`). Solo existe el texto propuesto en `docs/favoritos-decisiones.md` §9, aún pendiente de validación legal.
- `analytics.js`: lista cerrada `EVENTS`; no hay evento del aviso.

## Pasos
1. Almacén del aviso (`web/src/favorites.js` o módulo nuevo `web/src/storage-notice.js`, preferible por separado): clave propia `bolometro.favorites-notice.v1` con valor `"1"`. API `hasSeen()` / `markSeen()`, tolerante a fallos (try/catch, `storage` inyectable como en `createFavorites`). Si no se puede leer/escribir, recae en una variable en memoria (así, al menos una vez por sesión). Verificable con tests unitarios.
2. `favorite-button.js`: sustituir `noteShown` por el módulo del paso 1. Solo se muestra al añadir con éxito (`result.ok && added`), nunca al quitar, y se marca como visto al mostrarlo. Debe ser un toast propio, algo más largo (p. ej. `ms` 8000) y con `role=status`, no concatenado al «añadido». Mantener «Deshacer» en el toast de alta: el aviso va como segunda línea/elemento de texto dentro del mismo toast (nodo `<span>` extra con `textContent`) o, si `toast.js` no lo admite, ampliar `show` con un parámetro `note`. Sin `innerHTML`.
3. Textos (es y en), claves nuevas en `web/src/locales/{es,en}.json`:
   - `favoritesNoticeLocal`: es «Guardado en este dispositivo. Si borras los datos del navegador, se perderán.» / en «Saved on this device. If you clear your browser data, they will be lost.»
   - `favoritesSaveError`: reformular a «No se puede guardar en este navegador (modo privado o almacenamiento lleno). Tus favoritos solo durarán esta sesión.» / en equivalente. Revisar que `favoritesStorageNote` (usado en `/favorites`) siga coherente; puede ampliarse con la pérdida de datos.
   Mantener paridad de claves (hay test i18n).
4. Sin almacenamiento: al primer alta/baja con `status()==="error"` mostrar el aviso de sesión una vez por carga (no spameo en cada clic: recordar en memoria que ya se avisó; el estado `fav-error` en el botón se mantiene). Confirmar que sin `localStorage` (getter que lanza, `setItem` que lanza por cuota, `null`) la web no falla: la lectura inicial, el aviso del paso 1 y `track` no deben lanzar. Ojo: en ese caso el aviso del paso 1 no se muestra (se muestra el de sesión, que lo sustituye).
5. `/favorites` (`favorites-view.js`): mantener el aviso de error y la nota de almacenamiento; revisar el texto con los cambios del paso 3. Sin cambios de estructura.
6. Analítica (opcional, bajo coste): si se quiere medir, añadir `favorites_notice_shown` a `EVENTS` sin propiedades nuevas (sin slug). Decisión: NO añadir, no hay requisito en el ticket; documentarlo como descartado.
7. Política de privacidad: como no existe página, escribir el texto en `docs/privacidad-favoritos.md` (es, con versión en en la misma doc) a partir de `docs/favoritos-decisiones.md` §9, añadiendo: clave `bolometro.favorites.v1` y clave del aviso `bolometro.favorites-notice.v1`, finalidad funcional, sin cookies, sin envío a servidor, cómo borrarlo, y la advertencia de purga por el navegador. Actualizar §9 y §10 de `docs/favoritos-decisiones.md` (mencionar clave del aviso y que la validación legal sigue pendiente; un agente no la da). No crear ruta `/privacy` en este ticket (tocaría router, Worker `run_worker_first`, sitemap y SEO); queda como duda abierta para el orquestador.
8. Navegadores que limpian almacenamiento: documentar en `docs/favoritos-decisiones.md` (sección nueva «Persistencia por navegador») qué se sabe y qué NO está verificado en este entorno, sin inventar. Contenido: Safari con ITP elimina datos de scripts (localStorage incluido) de sitios sin interacción del usuario en 7 días de uso del navegador; no aplica a PWA añadida a pantalla de inicio (tiene contador propio); Safari y Firefox en modo privado: almacenamiento efímero o cuota 0 en versiones antiguas; Chrome puede expulsar datos «best effort» bajo presión de disco. Mitigaciones: el aviso, `navigator.storage.persist()` (decisión: no usar ahora, prompt/heurística distinta por navegador; dejar como mejora), y futura exportar/importar lista. Marcar claramente «según documentación pública de WebKit/MDN; comprobar manualmente en Safari real» (no hay datos reales de internet que el investigador deba dejar en `data/`).
9. Actualizar `CLAUDE.md` (línea de Favoritos) con una frase sobre el aviso y la clave nueva, y enlazar el nuevo doc.

## Tests (vitest + happy-dom, en `tests-js/`)
- Nuevo `storage-notice.test.js`: `hasSeen` falso al inicio, `markSeen` persiste, otra instancia con el mismo storage lo ve; storage `null`, `getItem`/`setItem` que lanzan: no lanza y cae a memoria.
- Ampliar `favorite-button.test.js`:
  - primer alta muestra `favoritesNoticeLocal`; segundo alta (tras quitar y volver a añadir) y «recarga» simulada (reimportar módulo con `vi.resetModules` o storage compartido) NO lo muestran.
  - quitar un favorito no consume el aviso.
  - con storage que lanza en `setItem`: sale el aviso de sesión (`favoritesSaveError` nuevo), la acción sigue en memoria y no se lanza excepción; con `globalThis.localStorage` ausente igual.
  - el toast de alta conserva el botón «Deshacer».
  - el texto se pinta con `textContent` (nombre con `<img onerror>` no crea nodos).
- `i18n.test.js` existente: paridad de claves es/en y que las claves nuevas existan en ambos.
- `favorites-view.test.js`: el aviso de error sigue saliendo con `status()==="error"` (ajustar texto si se compara).
- Comprobación final: `npm test`, `python3 -m pytest -q`, `npm run build`.

## Datos reales de internet
No hacen falta. No interviene el `investigador`.

## Riesgos y dudas abiertas
- Persistir el «ya visto» añade una segunda clave de localStorage: debe constar en la política (paso 7) y se borra al limpiar datos, tras lo cual el aviso reaparecerá (comportamiento aceptable y coherente).
- Si localStorage falla, el aviso «una vez» solo se garantiza por sesión/carga.
- El texto legal es propuesta; falta validación legal/privacidad humana (ver §10 de decisiones). Decidir si se crea una página `/privacy` en un ticket aparte.
- El comportamiento de Safari ITP no se puede probar en CI; se documenta por fuentes públicas y queda una comprobación manual pendiente.
- El texto del ticket dice «Si borras los datos del navegador, se perderán»; se mantiene literal añadiendo punto final.
