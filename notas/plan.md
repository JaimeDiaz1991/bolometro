# Plan BOLO-90: Navegación instantánea (View Transitions, Speculation Rules, bfcache)

## Objetivo
Hacer más fluida la navegación (agenda -> ficha de grupo/concierto) con Speculation Rules, View Transitions y bfcache, como mejora progresiva sin regresión en Firefox.

## Hallazgos del código
- No hay CSP (ni `_headers`, ni cabecera CSP en el Worker). Aun así la regla del repo prohíbe `<script>` inline.
- `web/src/styles.css:3` ya tiene `@media (prefers-reduced-motion: no-preference) { @view-transition { navigation: auto; } }`. Pero la navegación es SPA (`router.js`: clic en `a[data-link]` -> `preventDefault` + `pushState`), así que la transición cross-document NO se aplica al pulsar enlaces. Solo cubre cargas reales (recarga, pestaña nueva, Ctrl+clic). Para tarjeta -> ficha hace falta View Transition de mismo documento (`document.startViewTransition`).
- Speculation Rules y SPA: como el clic se intercepta, un prerender no se activa en la navegación interna. Solo ayuda a navegaciones reales (entrada desde otra pestaña, Ctrl+clic, recarga de URL). Además el prerender ejecuta JS (analítica/consentimiento) en la página especulada: `analytics.js` solo envía con consentimiento y los eventos son de favoritos, pero hay que comprobar que nada se dispare en `document.prerendering`.
- bfcache: el HTML lo sirve `withHtml` con `public, max-age=0, must-revalidate` (sin `no-store`, bien). `no-store` solo está en `POST /api/events` (JSON, no HTML). Falta comprobar que ningún JS use `unload`/`beforeunload` (grep previo en web/ y worker/: sin resultados).

## Pasos
1. Auditoría bfcache (sin cambios de código si todo está limpio): test que recorre `web/src` y `web/index.html` y falla si aparece `unload`, `beforeunload` o `onunload`; test del Worker que comprueba que ninguna respuesta HTML de rutas del front (`/`, `/bands/x`, `/conciertos/x`, `/en/...`, `/favorites`, 404) lleva `no-store` en `Cache-Control`. Si hay `pageshow` con `persisted`, no hace falta: el estado vive en el DOM.
2. Speculation Rules, opción segura: servir las reglas como recurso externo, sin script inline ni dependencia de CSP.
   - Crear `worker/speculation-rules.js` (puro) que exporta `SPECULATION_RULES`:
     `{"prerender":[{"where":{"and":[{"href_matches":"/*"},{"or":[{"href_matches":"/bands/*"},{"href_matches":"/conciertos/*"},{"href_matches":"/en/bands/*"},{"href_matches":"/en/conciertos/*"}]},{"not":{"href_matches":"/api/*"}},{"not":{"selector_matches":"[rel~=nofollow], [target=_blank]"}}]},"eagerness":"moderate"}]}`.
     `href_matches: "/*"` limita a mismo origen (los externos no casan con una ruta relativa al origen); `/api` queda excluido explícitamente.
   - El Worker responde `GET /speculationrules.json` con `content-type: application/speculationrules+json`, `ETag` y `CACHE_CONTROL` (de `cache-control.js`). Añadirlo a `run_worker_first` en `wrangler.jsonc`.
   - `withHtml` añade la cabecera `Speculation-Rules: "/speculationrules.json"` a las respuestas HTML del front (indexables y no). Alternativa descartada: inyectar `<script type="speculationrules">` inline en `renderHead` (funciona hoy, pero rompe la regla de no-inline y fallaría si algún día hay CSP sin `unsafe-inline`/hash).
   - Firefox y Safari ignoran la cabecera: no-op sin regresión.
   - Guardas de prerender: en `main.js`/`analytics.js`, diferir cualquier efecto (aviso de consentimiento, eventos) hasta `document.prerendering === false` (`prerenderingchange`). Test con `document.prerendering = true`.
3. View Transitions de mismo documento (tarjeta -> ficha):
   - Crear `web/src/view-transition.js`: `withTransition(update, { from })` que, si `document.startViewTransition` existe y `matchMedia("(prefers-reduced-motion: reduce)")` no coincide, llama a `startViewTransition(update)`; si no, ejecuta `update()` directo. Feature detection estricta: Firefox sin soporte ejecuta el camino actual intacto.
   - `router.js`: en `navigate`, envolver `listener?.(...)` con `withTransition`. Ojo: `renderConcertRoute` es asíncrono (fetch). Hay que devolver la promesa del render para que la transición espere al DOM nuevo (que `onRoute` devuelva la promesa de `renderRoute`, con tope de espera ~1 s y fallback). No usar en `popstate`, para no interferir con bfcache ni con la restauración de scroll.
   - Nombres únicos por página: no poner `view-transition-name` fijo en CSS. Al pulsar `.concert-link` (o el enlace de la tarjeta), un handler en `view-transition.js` asigna por JS, antes de `startViewTransition`, `view-transition-name: concert-date` al `.date-block` y `concert-band` al `.band a` (o `.band`) SOLO de la tarjeta pulsada (se guarda el `li` de origen). En la ficha (`renderConcertCard`) los mismos elementos reciben los mismos nombres justo tras el render, dentro del callback de la transición. Al terminar (`transition.finished`) se limpian los nombres de ambos lados. Así nunca hay dos elementos con el mismo nombre (si no, la transición se aborta). La vuelta (ficha -> agenda) queda sin nombres: fundido por defecto.
   - CSS en `styles.css`: dentro de `@media (prefers-reduced-motion: no-preference)`, `::view-transition-group(concert-date), ::view-transition-group(concert-band) { animation-duration: 250ms; }`. Con `reduce`: sin `@view-transition` ni animaciones, y el JS tampoco inicia transición.
   - Mantener la regla existente `@view-transition { navigation: auto }` (cubre cargas reales); documentar en comentario que para la SPA se usa la API de mismo documento. Verificar que el foco al `h1` (`finish()` en `renderRoute`) y `aria-busy` siguen funcionando tras la transición.
4. Documentación: añadir a `CLAUDE.md` una línea BOLO-90 (la tocará el orquestador/programador según el flujo) y comentario en `worker/index.js` sobre `/speculationrules.json` y la cabecera.
5. Verificación manual (checklist en el PR/ticket): Chrome (prerender visible en DevTools > Application > Speculative loads, transición de tarjeta a ficha, bfcache en Application > Back/forward cache), Firefox (navegación idéntica a la actual, sin errores de consola), `prefers-reduced-motion: reduce` (sin animación).

## Tests (vitest en `tests-js/`)
- `tests-js/speculation-rules.test.js`: forma del JSON (eagerness `moderate`, `prerender`, incluye `/bands/*` y `/conciertos/*` con y sin `/en`, excluye `/api/*`, sin URLs absolutas externas); el Worker sirve `/speculationrules.json` con content-type `application/speculationrules+json`, ETag, 304 y cabecera de caché; las respuestas HTML de `/`, `/bands/x`, `/conciertos/x`, `/en/` llevan `Speculation-Rules`; las respuestas de `/api/*` no la llevan; `index.html` y `dist` no contienen `<script type="speculationrules">` inline.
- `tests-js/bfcache.test.js`: ningún `unload`/`beforeunload` en `web/src` ni `index.html`; ninguna respuesta HTML del Worker con `no-store`.
- `tests-js/view-transition.test.js` (happy-dom, con `document.startViewTransition` simulado): sin soporte -> ejecuta `update` directo; con `reduce` -> no llama a `startViewTransition`; con soporte -> asigna `concert-date`/`concert-band` solo a la tarjeta pulsada, nunca nombres duplicados, y los limpia al terminar; `popstate` no usa transición; el render asíncrono se espera; si `update` falla no queda ningún nombre colgado.
- Ampliar `tests-js/router.test.js` (si existe) para comprobar que la navegación sigue llamando al listener con y sin soporte.
- Pruebas existentes (`npm test`, `python3 -m pytest -q`) y `npm run test:e2e` (axe) sin regresiones.

## Datos de internet
No hacen falta; no interviene el `investigador`.

## Riesgos y dudas abiertas
- Prerender solo ayuda en navegaciones reales, no en los clics del router SPA (se interceptan). Si se quiere acelerar la navegación SPA, sería otro ticket: precargar `/api/concerts/:slug` o `/api/bands/:slug` al hacer hover (prefetch). Decidir con el ticket: alcance actual cumple lo pedido, pero el beneficio real es limitado.
- Prerender ejecuta JS y analítica: hay que asegurar que nada cuenta visitas ni muestra el banner mientras `document.prerendering`.
- `startViewTransition` con render asíncrono puede dejar la pantalla congelada si el fetch tarda: tope de espera y fallback a render directo.
- Firefox soporta View Transitions de mismo documento solo en versiones recientes; sin soporte, el camino actual no cambia (criterio de aceptación). No se puede probar Firefox en happy-dom: se cubre con el test de feature detection y la comprobación manual.
- Cabecera `Speculation-Rules` exige el content-type exacto `application/speculationrules+json` y CORS/mismo origen: ya es mismo origen.
- `view-transition-name` asignado por JS dentro de listas con muchas tarjetas: solo se toca la tarjeta pulsada, sin coste.

## Ajustes tras revision (BOLO-90)
- View Transition solo con `navigate(..., { from })` (clic en tarjeta); idioma, toast y popstate sin transicion. Nombres del destino solo en `/conciertos/`.
- `withTransition` absorbe rechazos de la transicion; un error de `update` solo llega a quien espera; `onClick` del router lleva `.catch`.
- Speculation Rules con `eagerness: "conservative"`. No se excluye `[data-link]`: todos los enlaces internos lo llevan y se anularia el prerender. Limite: el SPA intercepta los clics en `a[data-link]` (pushState), asi que el prerender solo ayuda a navegaciones reales (nueva pestana, recarga, enlaces externos, Ctrl/Cmd+clic), no a los clics normales.
