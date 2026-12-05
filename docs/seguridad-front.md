# Seguridad del front: CSP y cabeceras (BOLO-98)
> BOLO-79: la CSP admite `https://challenges.cloudflare.com` en `script-src`, `connect-src` y `frame-src` (widget Turnstile de los formularios de feedback).


Todas las respuestas del Worker (API, HTML, assets, 304, 404, sitemap, robots) pasan por `applySecurityHeaders`
(`worker/security-headers.js`), que es el único punto de verdad. Los assets estáticos llevan las cabeceras porque
`wrangler.jsonc` usa `run_worker_first: ["/*"]` (se probó con `wrangler dev --local`: `not_found_handling: "404-page"`
sigue funcionando dentro de `env.ASSETS`, el 404 sale con estado 404 y cabeceras). No se usa `web/public/_headers`
para no duplicar la política. Coste: todas las peticiones invocan el Worker (plan gratuito: 100k/día).

## Interruptor Report-Only / enforce

`vars.CSP_MODE` en `wrangler.jsonc`: `"report-only"` (por defecto; cualquier otro valor también) o `"enforce"`.

Pasar a enforce:
1. Desplegar en `report-only` y vigilar Workers Logs (líneas JSON con `"type":"csp-violation"`) al menos 7 días sin violaciones.
2. Cambiar `CSP_MODE` a `"enforce"` y desplegar.
3. Vigilar los logs. Para volver atrás, poner `"report-only"` y desplegar.

Probar en local con enforce: `npx wrangler dev --var CSP_MODE:enforce`.

## Política

`default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; upgrade-insecure-requests; report-uri /api/csp-report; report-to csp`

- Sin `'unsafe-inline'` ni nonces: el front no tiene `<script>` ni `<style>` inline, ni `style=`, ni `on*=` (regla del proyecto, vigilada por `tests-js/no-unsafe-dom.test.js`).
- Estilos dinámicos por CSSOM (`style.setProperty`, `viewTransitionName`...): permitidos por CSP, no necesitan `unsafe-inline`.
- JSON-LD (`<script type="application/ld+json">`): es un bloque de datos, no se ejecuta y `script-src` no lo bloquea; no lleva hash ni nonce (un nonce obligaría a reescribir el HTML por petición y rompería el ETag estable). Si un navegador lo reportara en Report-Only, se reevaluaría.
- `connect-src 'self'`: el front solo hace `fetch` a `/api/*`. Los enlaces salientes (Maps, Calendar, entradas) son navegación y no les afecta.
- `frame-ancestors` y `report-uri` no valen en `<meta>`: por eso es cabecera.

## Otras cabeceras

| Cabecera | Valor |
|---|---|
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` (sin `preload`: `workers.dev` es dominio compartido) |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `geolocation=(self), camera=(), microphone=(), payment=(), usb=(), interest-cohort=()` (`geolocation=(self)` por «Cerca de mí», BOLO-74: solo se pide tras pulsar el botón) |
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` (compatibilidad con `frame-ancestors`) |
| `Cross-Origin-Opener-Policy` | `same-origin` |
| `Reporting-Endpoints` | `csp="/api/csp-report"` |

No se envía `Cross-Origin-Resource-Policy` para no impedir que redes sociales descarguen `og-image.png`.
`content-type`, `etag` y `cache-control` de cada respuesta no se tocan (las cabeceras se añaden después de calcular el ETag).

## Endpoint de reportes

`POST /api/csp-report` acepta `application/csp-report`, `application/reports+json` y `application/json`.
Máx. 8 KB (413), JSON inválido 400, `Sec-Fetch-Site: cross-site` 403, otros métodos 405 (`Allow: POST`); si todo va bien, 204 con `no-store` y sin cookies.
Solo se registra con `console.log` (Workers Logs), sin almacenar nada: directiva, `blocked-uri` reducido a origen o esquema,
ruta del documento sin query ni hash, `disposition`, código de estado y fichero de origen sin query. Se descartan `referrer`, `script-sample`, `original-policy`, IP y user-agent.

## Comprobaciones

- Auditoría de `dist/` (sin inline) cubierta por tests y por `tests-js/no-unsafe-dom.test.js` sobre el código fuente.
- Manual, pendiente: nota en securityheaders.com y MDN Observatory (la A+ llega con `enforce`, la herramienta puntúa la CSP aplicada) y revisar en un navegador real (`npm run test:e2e`) que no hay violaciones en menú, toast, diálogo de compartir, view transitions, favoritos y calendario.

## Formularios de feedback (BOLO-79)

- `POST /api/feedback` responde 503 si no hay `FEEDBACK_WEBHOOK_URL` https válido (o falta `TURNSTILE_SECRET`): nunca un 204 que pierda el aviso. Honeypot relleno: 204 falso sin verificar ni entregar.
- `TURNSTILE_MODE=off` es solo para desarrollo local (`.dev.vars`); no debe definirse en `wrangler.jsonc` (lo vigila un test).
- Turnstile se carga y monta al abrir el formulario (primer foco o apertura del diálogo), una vez por formulario, no al pintar la lista.
