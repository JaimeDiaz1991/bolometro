# Plan BOLO-79: formularios «Sugiere un grupo» y «Reportar error»

## Objetivo
Permitir, sin cuenta y con Turnstile como anti-spam, sugerir un grupo y reportar un error de un concierto mediante `POST /api/feedback`, que reenvía a un destino abstracto (webhook opcional).

## Pasos (primera parte mínima)
1. `worker/feedback.js` (puro, sin I/O salvo `fetch` inyectable):
   - `validateFeedback(body)`: `type` = `suggest_band` | `report_error`.
     - `suggest_band`: `name` (1-80) y `url` (https; web o Spotify, host en lista permitida o cualquier https).
     - `report_error`: `slug` (formato de `worker/concert-slug.js`), `field` en `date|venue|price|tickets|cancelled`, `text` opcional (máx. 300).
     - Más `token` (Turnstile) obligatorio y un honeypot `website_hp` que debe venir vacío.
     - Rechaza claves desconocidas, tipos incorrectos y `<`/`>` (sanitiza con trim y colapso de espacios). Devuelve `{ok, value}` o `{ok:false, error}`.
   - `verifyTurnstile(token, env, fetchFn)`: POST a `https://challenges.cloudflare.com/turnstile/v0/siteverify` con `env.TURNSTILE_SECRET`. Si falta el secreto, falla cerrado (503), salvo que `env.TURNSTILE_MODE === "off"` (solo dev/test). No se envía la IP.
   - `deliverFeedback(value, env, fetchFn)`: si hay `env.FEEDBACK_WEBHOOK_URL` (https), hace POST JSON con `labels: ["feedback-usuario"]`. Si no, solo `console.log` de `{type, field}` sin datos personales.
2. `worker/index.js`: ruta `POST /api/feedback` siguiendo `postEvent` (límite de tamaño 413, 400 de validación, 403 de Turnstile, 503 sin secreto, 502 si falla el webhook, 204 correcto, `no-store`, sin cookies). Documentar en `docs/openapi.yaml`.
3. CSP en `worker/security-headers.js`: añadir `https://challenges.cloudflare.com` a `script-src`, `frame-src` y `connect-src`. Documentarlo en `docs/seguridad-front.md`. Sigue sin haber nada inline.
4. Front:
   - `web/src/turnstile.js`: carga perezosa del script externo solo al abrir un formulario. La clave de sitio sale de `web/src/site.js` (`TURNSTILE_SITE_KEY`, vacía = widget oculto y envío sin token, el Worker decide).
   - `web/src/feedback-form.js`: formularios con DOM API (sin `innerHTML`), etiquetas accesibles, estado de envío y errores `role="status"`.
   - Ruta `/sugerir` (`router.js`, `head.js`, noindex, fuera del sitemap, `run_worker_first`): formulario «Sugiere un grupo». Enlazar desde el «sin resultados» del buscador y el pie (sustituye al enlace a issues).
   - `web/src/actions-menu.js` + `render.js`: entrada «Reportar error» en el menú ⋯ que abre un `<dialog>` por tarjeta (mismo patrón que Compartir, `command="show-modal"`) con el formulario de reporte (`slug` de la tarjeta).
5. i18n: claves nuevas en `web/src/locales/es.json` y `en.json`.
6. Docs: `data/README.md` o `docs/feedback.md` con el contrato, las variables (`TURNSTILE_SECRET`, `FEEDBACK_WEBHOOK_URL`) y el pendiente. Actualizar el CLAUDE.md del repo con una línea.

## Tests (vitest)
- `tests-js/feedback.test.js`: validación (válidos, claves extra, `<>`, longitudes, honeypot, URL no https), Turnstile (ok, ko, sin secreto = cerrado, fetch caído), reparto (webhook con etiqueta, sin webhook solo log sin datos personales).
- `tests-js/feedback-endpoint.test.js`: la ruta con Worker simulado (204/400/403/413/503/405 con GET).
- `tests-js/feedback-form.test.js` (happy-dom): envía el payload correcto, muestra errores, el dialog se abre desde el menú ⋯.
- Ajustar `tests-js/no-unsafe-dom.test.js` y los tests de CSP para el nuevo origen. Regresión: `npm run check` y `pytest -q`.

## Datos reales
No hacen falta; no interviene el `investigador`.

## Fuera de alcance (tickets pendientes)
- Crear el ticket Jira real desde el webhook (automatización o Worker intermedio con etiqueta `feedback-usuario`).
- Alta de claves Turnstile (sitekey y secreto, `wrangler secret put TURNSTILE_SECRET`).
- Límite de frecuencia por IP/DO, QR y revisión de privacidad del texto libre.

## Riesgos
- Sin claves, en producción el endpoint falla cerrado (503): el front debe mostrar un error amable.
- El widget externo exige la CSP ampliada (primero Report-Only). La interacción real con el widget no se prueba en happy-dom.
- Los textos libres pueden contener datos personales: no loguearlos y avisar en el formulario.
- El `<dialog>` dentro de las tarjetas puede chocar con el menú popover; reutilizar el patrón de Compartir de BOLO-93.
