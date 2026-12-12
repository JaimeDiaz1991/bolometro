# BOLO-179 · PWA 2: service worker mínimo (sin push)

## Objetivo
Con la red cortada, `/` y `/en` muestran la última agenda (avisando de que es una copia) y el resto de rutas una página offline bilingüe.

## Diseño
- Fuente `web/sw/sw.js` (sin Workbox). Un plugin en `vite.config.js` emite `dist/sw.js` (scope `/`) sustituyendo la versión
  (hash de fuente del SW + nombres de assets + ficheros offline) y la lista de precarga (`/assets/*.js|css`, fuentes, offline).
- Precarga en `install`: esa lista + `/`, `/en`, `/api/concerts`, `/api/bands`, `/api/styles` (la primera visita aún no está controlada).
  `skipWaiting` + `clients.claim`; `activate` borra las otras cachés `bolo-*`.
- Peticiones (solo GET, mismo origen; guardar solo 200 sin redirección):
  - Navegación a `/` y `/en`: red primero; se guarda solo sin query. Sin red: copia de `/` o `/en` (ignorando la query).
  - Otras navegaciones: red; sin red, página offline. No se guardan.
  - `/api/concerts`, `/api/bands`, `/api/styles` SIN query: red primero; sin red, copia con cabecera `x-bolo-offline: 1`.
  - `/assets/*`, `/fonts/*`: caché primero (y guardar al vuelo).
  - Todo lo demás pasa sin tocar: POST, `bandIds`/favoritos, `/api/metrics`, `/api/vitals`, `/metrics`, `/ical/*`, Turnstile.
- Solo se usa la copia si `fetch` rechaza; un 4xx/5xx se devuelve tal cual.

## Pasos
1. `worker/security-headers.js`: `worker-src 'none'` -> `'self'`; actualizar `tests-js/security-headers.test.js` y `docs/seguridad-front.md`.
2. Página offline `web/public/offline.html` + `offline.css`: ES y EN en la misma página (`lang` por bloque), enlace «Reintentar» a `/`,
   sin JS ni nada inline, `color-scheme: light dark`, sin literales que rompan `tokens-no-hardcode`. Pedirla como `/offline`
   (los assets redirigen `.html` y una respuesta redirigida no sirve para navegar). Verificar con `wrangler dev` que da 200.
3. `web/sw/sw.js` con las reglas de arriba.
4. Plugin en `vite.config.js`. Si una entrada de la precarga falla, falla la instalación (no dejar una caché a medias).
5. `web/src/sw-register.js`, llamado desde `main.js`: solo si hay `serviceWorker`, tras `load` y dentro de `whenActivated`
   (no en prerender); errores silenciados. Sin `unload`.
6. Datos de copia: `api.js` marca `data.offline` si llega la cabecera; en la agenda se quitan los conciertos ya pasados
   (fecha real de Madrid, no el `today` guardado) y se muestra un aviso ES/EN «Sin conexión: agenda guardada, puede haber cambios»
   reutilizando las clases de `renderStaleNotice` (CSS sin crecer). Sin esto se enseñarían datos viejos como vigentes.
7. Privacidad: nueva clave `privacyLocal4` en `es.json`/`en.json` y en `privacy-view.js` (copia local de la agenda, sin favoritos, no se envía).
8. `playwright.config.js`: `serviceWorkers: "block"` por defecto (el SW se salta `page.route` y alteraría los e2e actuales);
   el spec nuevo usa `test.use({ serviceWorkers: "allow" })`.
9. Línea en `CLAUDE.md` (PWA 2) con cómo retirar el SW: publicar un `sw.js` que borre cachés y haga `unregister()`.
10. `npm run check`, `npm run size` (JS y CSS dentro del presupuesto, sin tocar umbrales), `python3 -m pytest -q`, `npm run test:e2e`.

## Tests que lo demuestran
- `tests-js/sw.test.js` (ejecuta `sw.js` con `self`/`caches`/`fetch` falsos): red primero; copia sin red con cabecera; offline para otras rutas;
  no intercepta POST, métricas ni `bandIds`; no guarda no-200 ni HTML con query; `activate` limpia versiones viejas.
- Build: `dist/sw.js` sin marcadores, lista con los assets reales, versión distinta si cambian los assets.
- `api.js`/vista: aviso solo con `offline`, concierto pasado filtrado. Privacidad y paridad de locales.
- `e2e/offline.spec.js`: cargar `/` (y `/en`), esperar `serviceWorker.ready` y control, `context.setOffline(true)`, recargar: filas
  visibles + aviso; visitar `/bands/<slug>`: página offline ES/EN, con axe.

## Riesgos y dudas
- `setOffline` en Chromium puede no cortar los `fetch` del SW: el test debe exigir el aviso (prueba que sale de caché); si no corta,
  buscar otra forma de cortar la red en el e2e, sin darlo por bueno.
- Fuera (opción conservadora): copia de fichas, `/favorites`, `/entradas` y filtros por estilo (`?style=`) sin red; push.
- `/?estilo=...` o `?style=` sin red: la SPA puede mostrar error sobre el HTML guardado; comprobar que no queda en blanco.
- Riesgo de entrega: un SW defectuoso persiste en navegadores; y se relaja la CSP (`worker-src`). Nivel 1: lo fusiona una persona.
- Instalación descarga assets y agenda una segunda vez (tras `load`); revisar que Lighthouse no empeora.
- Sin verificar en dispositivo real ni en Safari/Firefox.

## Datos de internet
No hacen falta.
