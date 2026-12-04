# Plan BOLO-47: analítica de favoritos y panel de métricas

## Objetivo
Medir adopción e impacto de favoritos de forma anónima: el front envía eventos solo con consentimiento y el Worker los agrega en contadores. Un panel `/metrics` muestra los agregados.

## Estado actual (leído)
- `web/src/analytics.js` solo emite un `CustomEvent` local y llama a `window.bolometroAnalytics`. No envía nada. `EVENTS` usa los nombres `favorite_add`, `favorite_remove`, `favorite_undo`, `favorites_view` y `favorites_filter_toggle`. Solo admite la propiedad `source` (band, concert, directory, favorites).
- No existe ningún consentimiento de analítica. Hoy es «local sin envío». Hay que crear uno mínimo, con opt-in y desactivado por defecto.
- `docs/favoritos-decisiones.md` §8 descartó enviar `band_id` por privacidad. Aquí se hace solo con consentimiento y de forma agregada (ver Decisiones).
- No hay backend de analítica ni D1 ni KV. `wrangler.jsonc` solo tiene `ASSETS`.
- El clic en «Comprar entradas» sale de `render.js` (`externalLink`, ~l.139) y de `calendar-render.js` (l.27).

## Decisiones (documentar en `docs/analitica-favoritos.md` y actualizar §8 de `favoritos-decisiones.md`)
1. **Consentimiento**: nuevo `web/src/consent.js` con la clave `bolometro.analytics-consent.v1` (`"granted"` o `"denied"`; ausente significa sin decidir, así que no se envía nada). Un banner discreto con «Aceptar» y «Rechazar» pregunta una vez. Un enlace en el pie permite cambiar la decisión. Textos ES y EN en `locales/`. Sin consentimiento, `track` conserva el comportamiento local actual y no hace ninguna petición. La validación legal sigue pendiente (no la da un agente).
2. **Nombres de eventos**: se mantienen los internos y se envía el nombre del ticket mediante un mapa (`favorite_add` → `favorite_added`, `favorite_remove` → `favorite_removed`, `favorite_undo`, `favorites_filter_toggle` → `favorites_filter_toggled`, `favorites_view` → `favorites_page_viewed`). Se añade `ticket_click_from_favorites`, que cumple el requisito «clic en Comprar entradas desde favoritos».
3. **Propiedades**: `band_id` (slug, solo en los eventos de alta, baja y deshacer), `source`, con el mapeo ficha=`band`, tarjeta=`concert`, búsqueda=`directory` (más `favorites`), y `favorites_count`. `band_id` es el único dato sensible. Se envía solo con consentimiento. El servidor no lo asocia a ningún visitante, solo incrementa un contador por grupo. No se envía ningún identificador de visitante ni de sesión.
4. **Métricas por visitante sin identificador**: el cliente guarda un flag local `bolometro.visited.v1`. Al cargar la app, con consentimiento, envía un único evento `visit` por sesión (sessionStorage) con `returning` (bool) y `favorites_count` (0 o más). El servidor calcula todo sobre visitas, no sobre personas únicas, y el panel lo indica así:
   - % de visitas con ≥1 favorito = `visits_with_fav / visits`
   - media de favoritos = `sum_favorites / visits`
   - tasa de retorno, separada por con y sin favoritos = `returning / visits` en cada grupo
   - uso del filtro = `filter_toggled / visits` (más el contador bruto)
   - top de grupos = contadores `band_id` de `favorite_added` menos `favorite_removed`, con un mínimo en cero
   - clics en entradas desde favoritos = contador
5. **Almacenamiento y agregación**: Durable Object con SQLite (`MetricsDO`, una única instancia). Solo requiere `durable_objects.bindings` y `migrations` (`new_sqlite_classes`) en `wrangler.jsonc`, sin ids ni secretos, y se despliega con el CI actual. Guarda contadores (`name`, `key`, `count`, y el día UTC para una serie diaria opcional). No guarda IP, UA ni marcas de tiempo por evento. Alternativa descartada: Analytics Engine, porque leerlo exige un API token (secreto).
6. **API**:
   - `POST /api/events` con JSON `{name, source?, band_id?, favorites_count?, returning?}`. Valida con allowlist (nombre, source, slug conocido en `repository.getBand` y `favorites_count` entero 0..200). Responde 204 o 400, con cuerpo máximo de 1 KB. Sin cookies. `Cache-Control: no-store`.
   - `GET /api/metrics` devuelve los agregados en JSON (público, solo contadores, ETag y caché corta como el resto).
   - Se añaden ambas a `docs/openapi.yaml` y a `run_worker_first` (`/metrics` incluido).
   - Límite de abuso: tope de cuerpo y validación. El rate limit queda como riesgo documentado.
7. **Panel**: ruta del front `/metrics` (`metrics-view.js`, noindex, fuera del sitemap, servida por el Worker como `/favorites`). Muestra tarjetas con los 6 indicadores, una tabla del top de grupos y la nota «datos agregados por visitas, solo de quienes aceptaron». Textos en ES y EN. Sin `innerHTML` con datos.

## Pasos (cada uno verificable)
1. `consent.js` más banner, enlace del pie e i18n. Verificar con tests-js: por defecto no hay consentimiento, aceptar y rechazar persisten, y storage roto no lanza error.
2. Ampliar `analytics.js`: mapa de nombres, propiedades (`band_id`, `source`, `favorites_count`), flag `visited` y evento `visit` por sesión. Si hay consentimiento, envía con `navigator.sendBeacon` o `fetch` con keepalive a `/api/events`. Mantiene el CustomEvent y el hook. Un fallo nunca rompe la página.
3. Instrumentar los puntos de emisión: `favorite-button.js` (pasar `slug` y `favorites_count`), `render.js` (filtro y clic en entradas), `app.js` (`favorites_view` y `visit`), y `calendar-render.js` si aplica. El clic en entradas solo cuenta si la vista es `/favorites` o `?fav=1`.
4. Worker: `worker/metrics.js` (validación y lógica pura de agregación) y `MetricsDO` (contadores). Rutas `POST /api/events` y `GET /api/metrics` en `index.js`. Actualizar `wrangler.jsonc` y `openapi.yaml`.
5. Panel `/metrics`: `metrics-view.js`, ruta en `router.js`, `head.js` (noindex), `run_worker_first` y Worker (HTML con noindex, sin sitemap).
6. Documentación: `docs/analitica-favoritos.md` (decisiones, definiciones de métricas, limitaciones) y actualizar §8 y §10 de `favoritos-decisiones.md` y `CLAUDE.md` (estructura).
7. Ejecutar `python3 -m pytest -q`, `npm test` y `npm run build`.

## Tests que lo demuestran
- `tests-js/analytics.test.js`: sin consentimiento no se llama a fetch ni sendBeacon. Con consentimiento se envía cada uno de los 5 eventos con `band_id`, `source` y `favorites_count` correctos. Los nombres mapeados son los del ticket. No se envían propiedades fuera de la allowlist ni slugs inválidos. Un fallo de red no lanza error.
- `tests-js/consent.test.js`: estados y persistencia.
- Tests de integración de los puntos de emisión: favorite-button (alta, baja y deshacer, con origen ficha, tarjeta y búsqueda), toggle del filtro, vista de favoritos y clic en entradas desde favoritos.
- `tests-js/metrics.test.js` (worker): `/api/events` con 204 para eventos válidos y 400 para inválidos (nombre, slug desconocido, cuerpo grande, JSON roto). `/api/metrics` calcula bien porcentajes, media, retorno con y sin favoritos y top de grupos. Con cero visitas no hay división por cero. Cabeceras no-store, ETag y 304 donde aplique.
- `tests-js/metrics-view.test.js` (happy-dom): el panel pinta indicadores y estado vacío, y no usa `innerHTML`.
- Los tests de Python no cambian. Si cambia `data/`, no cambia nada.

## Datos reales de internet
No hacen falta. El investigador no interviene.

## Riesgos y dudas abiertas
- Revisión legal/privacidad pendiente: el opt-in cubre el envío, pero `band_id` contradice la decisión previa de BOLO-40 (§8). Se resuelve con consentimiento y agregación, y debe confirmarlo una persona.
- Las métricas son por visita, no por visitante único, porque no hay identificador. La «tasa de retorno» es el porcentaje de visitas de quien ya había visitado.
- Solo se mide a quien consiente, así que hay sesgo de muestra y las cifras serán menores.
- Durable Object único: techo de rendimiento y spam de `/api/events` sin rate limit (se mitiga con allowlist, y el rate limit de Cloudflare se deja como mejora).
- Hacer el panel público expone contadores agregados. Es aceptable (no hay datos personales) pero hay que confirmarlo. La alternativa es protegerlo con Cloudflare Access (configuración externa).
- Los tests del Worker con Durable Object requieren un DO simulado en memoria detrás de una interfaz (`repository`-style). No se usa miniflare real si no está ya en las dependencias.
- Cambios de CSP o de headers: comprobar que no hay CSP que bloquee `fetch` a `/api/events` (mismo origen, no debería).
