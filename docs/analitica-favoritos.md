# Analítica de favoritos (BOLO-47)

Estado: **propuesto, pendiente de validación legal/privacidad** (no la puede dar un agente). Sustituye al §8 de `favoritos-decisiones.md` en lo que se refiere al envío de datos.

## Consentimiento
- Opt-in, desactivado por defecto: clave `bolometro.analytics-consent.v1` (`granted` o `denied`; ausente = sin decidir = no se envía nada).
- BOLO-70: el aviso compacto (barra inferior, sin tapar contenido) NO sale al cargar: solo al marcar el primer favorito si no hay decisión (evento `bolometro:favorite-added`). Botones Aceptar / Rechazar / «Ahora no»; cerrar (o Esc) = «no por ahora»: guarda `bolometro.analytics-snooze.v1` y no vuelve a preguntar en 14 días. Enlaza a `/privacidad`. BOLO-93: el aviso es un `popover="manual"` no modal (sin trampa de foco); Esc lo cierra solo si nadie más lo ha gestionado y no hay menú ni diálogo abierto, y el toast se apila encima sin solaparse (`--consent-h`). El botón «Preferencias de analítica» del pie permite cambiar la decisión. Rechazar borra `bolometro.visited.v1` y `bolometro.visit-sent.v1`.
- Sin consentimiento solo queda el comportamiento local anterior (`CustomEvent` y hook, sin slug) y no se hace ninguna petición.

## Eventos
| Interno (front) | Enviado a `POST /api/events` | Propiedades |
|---|---|---|
| `favorite_add` | `favorite_added` | `source`, `band_id`, `favorites_count` |
| `favorite_remove` | `favorite_removed` | `source`, `band_id`, `favorites_count` |
| `favorite_undo` | `favorite_undo` | `source`, `band_id`, `undo_of` (`add`/`remove`), `favorites_count` |
| `favorites_filter_toggle` | `favorites_filter_toggled` | `favorites_count` |
| `favorites_view` | `favorites_page_viewed` | `favorites_count` |
| `ticket_click_from_favorites` | `ticket_click_from_favorites` | `favorites_count` (solo en `/favorites` o con `?fav=1`) |
| (al cargar, 1 por sesión) | `visit` | `returning`, `favorites_count` (0..200) |

`favorites_count` es el nº de favoritos tras la acción (entero 0..200).
`source`: ficha = `band`, tarjeta = `concert`, búsqueda/directorio = `directory`, y `favorites`.
No se envía ningún identificador de visitante ni de sesión, ni IP, ni user agent se guardan. `band_id` es el único dato sensible: solo se envía con consentimiento y el servidor únicamente incrementa un contador por grupo.

## Almacenamiento
Durable Object `MetricsDO` (SQLite, instancia única `global`, binding `METRICS` en `wrangler.jsonc`). Guarda solo contadores agregados, sin marcas de tiempo por evento. Se descartó Analytics Engine porque leerlo exige un API token (secreto).

## Rendimiento real (BOLO-97)
Con el mismo consentimiento se miden Core Web Vitals (LCP, INP, CLS) con la librería `web-vitals`, cargada con `import()` dinámico solo si hay consentimiento (`web/src/vitals.js`). El navegador envía `POST /api/vitals` con la métrica, su calificación, la ruta normalizada (sin slugs ni prefijo de idioma), el tipo de dispositivo (por ancho de pantalla, no por user agent) y atribución reducida a enumeraciones (fase dominante, tipo de elemento): nunca selectores, URLs ni textos. El servidor solo guarda histogramas diarios (día de Europe/Madrid) por ruta x dispositivo x métrica en la clave `vitals` del mismo Durable Object (sin migración nueva), 30 días de retención, sin valores sueltos, IP, user agent ni identificador. `GET /api/vitals` devuelve el p75 estimado por interpolación del histograma y `null` con menos de 5 muestras; el panel `/metrics` lo muestra. Limitación: en la SPA la ruta es la de la carga inicial y las navegaciones internas no se miden aparte. El aviso de consentimiento y `/privacidad` mencionan el rendimiento. Pendiente de validación legal/privacidad como el resto de la analítica (BOLO-40/47).

Consentimiento versionado (BOLO-97): al aceptar se guarda también `bolometro.analytics-consent-version.v1 = "2"`. Quien aceptó antes (valor `granted` sin versión, solo favoritos) conserva la analítica de favoritos pero NO envía vitals (`hasVitalsConsent()` es falso); el aviso se vuelve a mostrar en su siguiente favorito (`needsReconsent()`; cerrarlo lo pospone 14 días) y al aceptar de nuevo se activan los vitals. Rechazar borra la versión.

Sesgo de muestra: el RUM solo cubre a quien ve el aviso (tras el primer favorito) y acepta; es una muestra pequeña y sesgada hacia usuarios activos, útil para tendencias y no como cifra absoluta (ver `docs/informe-rendimiento.md`).

Límites de `POST /api/vitals`: exige `Content-Type: application/json` (415), cuerpo de máx. 512 B (413) y un tope de 2.000 eventos por día y serie (métrica x ruta x dispositivo) en el Durable Object (429); superado el tope no se cuenta más ese día.

## API y panel
- `POST /api/events`: allowlist estricta (nombre, `source`, slug conocido, `favorites_count` entero 0..200, propiedades desconocidas rechazadas). 204, 400, 405, 413 (cuerpo > 1 KB) o 503. `Cache-Control: no-store`, sin cookies.
- `GET /api/metrics`: informe público de contadores, con ETag y caché corta. Contrato en `docs/openapi.yaml`.
- Panel `/metrics` (noindex, fuera del sitemap).

## Cobertura de datos (BOLO-62)
`GET /api/metrics` incluye `dataCoverage` y el panel `/metrics` la muestra en cuatro tarjetas. **No es analítica de usuarios**: se calcula en cada petición desde los datos publicados (`buildCoverage` en `worker/metrics.js`), no usa el Durable Object y no requiere consentimiento. Por eso se sirve también sin el binding `METRICS` (visitas a 0, sin 503 en `GET`).

## Definición de las métricas
Todo se calcula sobre **visitas**, no sobre personas únicas (no hay identificador).
- % de visitas con favoritos = visitas con ≥1 favorito / visitas.
- Media de favoritos = suma de `favorites_count` / visitas.
- Tasa de retorno con (o sin) favoritos = visitas de quien ya había visitado / visitas de ese grupo.
- Uso del filtro = `favorites_filter_toggled` / visitas (más el contador bruto).
- Top de grupos = `band_id` añadidos − quitados (deshacer cuenta en sentido contrario), mínimo 0, top 10.
- Clics en entradas desde favoritos = contador.
Con cero visitas los porcentajes son `null` (el panel muestra «n/d»).

## Limitaciones y riesgos
- **Las cifras no son fiables como medida exacta ni como defensa frente a abuso:** el endpoint es público y sin autenticación, así que cualquiera puede inflar contadores. Solo se rechazan peticiones con `Sec-Fetch-Site: cross-site` (403), que un cliente no navegador puede omitir. Úsense como orientación.
- Sesgo de muestra: solo se mide a quien acepta; las cifras serán menores que el uso real.
- Un visitante que borra datos del navegador cuenta como nuevo.
- Sin rate limit: la mitigación es la validación estricta y el tope de cuerpo. Un rate limit de Cloudflare queda como mejora.
- Instancia única del Durable Object: techo de rendimiento aceptable al volumen actual.
- El panel es público (solo agregados). Alternativa: protegerlo con Cloudflare Access (configuración externa).
- `band_id` contradice la decisión previa de BOLO-40 (§8); se resuelve con consentimiento y agregación, y debe confirmarlo una persona.
