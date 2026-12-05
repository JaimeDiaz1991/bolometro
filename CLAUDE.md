# Bolómetro

Rastreador de conciertos: qué artistas tocan, dónde y cuándo. Proyecto del laboratorio de desarrollo agéntico
(hermano de `~/agentes-lab`, el conversor de temperaturas). Responde siempre en español.

## Jira: la fuente de las demandas

Todo el trabajo sale de un ticket del proyecto Jira `BOLO` (https://jaime-is-a-dev.atlassian.net, proyecto «Bolómetro»).
Se usa `jira` (jira-cli). Su proyecto por defecto es `CONV`, así que **pasa siempre `-p BOLO`** a los comandos que no llevan clave.

- Si el usuario pide algo sin dar un ticket, crea antes uno y díselo (el tipo se llama `Tarea`, no `Task`):
  `jira issue create --no-input -p BOLO -tTarea -s "<resumen>" -b "<descripción>"`
- Leer un ticket: `jira issue view BOLO-N --plain --comments 5`
- Ver pendientes: `jira issue list -p BOLO --plain -s "To Do"`
- Comentar: `jira issue comment add BOLO-N "<texto>" --no-input` (para un archivo: `--template notas/plan.md`)
- Mover: `jira issue move BOLO-N "<transición>"`. Transiciones → estado del tablero:
  `Por hacer` → Tareas por hacer · `En curso` → En curso · `In Review` → En revisión · `Listo` → Finalizada
- Si `jira` falla por autenticación: `export JIRA_API_TOKEN="$(security find-generic-password -s jira-cli -w)" && jira ...`
  Nunca muestres el token ni lo escribas en archivos, comentarios o commits.
- Solo el orquestador usa `jira`; los subagentes no tocan Jira.
- El repo es público: no escribas correos ni datos personales en él.

## Modo autónomo (despachador)

El despachador vive en `~/agentes-lab/scripts/despachador.py` y atiende también a `BOLO`: coge el ticket,
crea un worktree en `../bolometro-worktrees/BOLO-N`, lanza `claude -p` con `scripts/prompt-agente.md`, verifica
los tests, sube `VERSION`, fusiona el PR, etiqueta la release y cierra el ticket. El despliegue no lo hace él: lo hace GitHub Actions al fusionar en `main`.

- Si te lanza el despachador, sigue `scripts/prompt-agente.md`: no esperes aprobaciones y no hagas push, merge,
  despliegue ni cambies `VERSION`.

## Flujo de trabajo (orquestación)

Tú (la sesión principal) eres el ORQUESTADOR. Para cada ticket `BOLO-N`:

1. Lee el ticket. Muévelo a `En curso`.
2. Delega en `planificador` → `notas/plan.md`. Comenta el plan en el ticket.
3. Si el plan necesita datos reales, delega en `investigador` → `data/` y `notas/investigacion.md`.
4. Delega en `programador` → implementa con tests.
5. Mueve a `In Review`. Delega en `revisor` (sin contexto de la implementación).
6. Si dice CAMBIOS NECESARIOS, vuelve al paso 4 con sus hallazgos (máximo 2 vueltas).
7. Comenta en el ticket el veredicto del revisor, el resultado de los tests y las fuentes de los datos.

## Estructura
- `src/` código Python: modelo y validación de `data/*.json` (fechas, horas, campos, URLs https)
- `tests/` tests de Python (pytest)
- `worker/` Cloudflare Worker: `GET /api/concerts?band=&bandIds=&style=&city=&from=&to=`, `/api/bands` (con `?ids=a,b`: esos grupos con `nextConcert` y `notFound`; `bandIds` vacío => `[]`, máx. 100 slugs, 400 si son inválidos), `/api/bands/:slug`, `/api/bands/:slug/related`, `/api/styles`, `POST /api/events` y `GET /api/metrics`
  (próximos conciertos filtrados y ordenados en el servidor, «hoy» en Europe/Madrid; `related.js` calcula los grupos relacionados) y delegación del resto en los assets (`env.ASSETS`)
  Las respuestas 200 de `/api/*` llevan `ETag` (SHA-256 del cuerpo), responden 304 a `If-None-Match` y usan `s-maxage` + `stale-while-revalidate`; los errores no se cachean.
  En `/api/concerts` agregado, `updated_on` es la fecha más antigua y `sources` la unión de los grupos con conciertos (BOLO-51).
  El Worker no conoce ningún grupo: lee de `worker/repository.js` (listBands, getBand, listConcerts, listStyles, related; async),
  alimentado por `worker/data-index.generated.js`, que genera `scripts/build-data-index.mjs` (`npm run build:data`, ignorado por git; corre solo antes de `test`, `build` y `check:worker`).
- SEO: `worker/seo.js` (puro) inyecta en el HTML de `/bands/:slug` y `/styles/:slug` title, description, canonical y og:*/twitter:* (slug desconocido: status 404 + `noindex`, el front pinta la página; rutas desconocidas: `dist/404.html` con `not_found_handling: "404-page"`, BOLO-56) y genera `/sitemap.xml` y `/robots.txt` desde `repository.js` (en `run_worker_first`). El origen vive en `web/src/site.js` (`SITE_ORIGIN`), compartido con `head.js`.
- Favoritos (BOLO-39, solo cliente, sin login): `web/src/favorites.js` (localStorage `bolometro.favorites.v1`), `favorite-button.js`, `toast.js`, `analytics.js` (eventos locales anónimos, sin slug) y `favorites-view.js` (ruta `/favorites`, noindex, fuera del sitemap; el Worker la sirve con `run_worker_first`). Filtro «Solo favoritos» en la agenda: `?fav=1`.
- Calendario (BOLO-52): el detalle de un día muestra el grupo con enlace; seleccionar un día filtra el listado (no va a la URL) y se deselecciona pulsándolo de nuevo o con «Quitar filtro de día». En un mes vacío hay botones de salto al mes anterior/siguiente con conciertos (BOLO-69, `adjacentConcertMonth`).
- Favoritos entre dispositivos (BOLO-76, solo cliente): `web/src/favorites-share.js` (puro: `parseShareParam`, `buildShareUrl`, `exportJson`, `parseImport`, `mergeFavorites`), `favorites.addMany`; `/favorites?g=a,b` muestra un aviso con «Añadir»/«Descartar» (no guarda sin confirmar, filtra contra `/api/bands`, limpia la URL) y la vista añade copiar enlace, descargar e importar JSON (máx. 10 KB). QR y sincronización en servidor, fuera (ver `docs/favoritos-decisiones.md`).
- Decisiones de favoritos (BOLO-40, propuesto, pendiente de revisión y validación legal/privacidad): `docs/favoritos-decisiones.md`
- Analítica de favoritos (BOLO-47, opt-in): `web/src/consent.js` + `consent-banner.js` (consentimiento), `analytics.js` (envía a `POST /api/events` solo con consentimiento), `worker/metrics.js` (validación, agregación y Durable Object `MetricsDO`, binding `METRICS`), `GET /api/metrics` y panel `/metrics` (`metrics-view.js`, noindex). Detalle en `docs/analitica-favoritos.md`.
- Aviso de analítica (BOLO-70): solo tras el primer favorito, compacto, cerrar = esperar 14 días, página `/privacidad` (`privacy-view.js`) y preferencias en el pie. Detalle en `docs/analitica-favoritos.md`.
- QA de favoritos (BOLO-48): `docs/plan-pruebas-favoritos.md` (matriz y checklist manual) y tests de flujo `tests-js/favorites-{e2e,edge,a11y}.test.js` con helper `tests-js/helpers/favorites-e2e.js` (axe-core en happy-dom)
- Estilos con conciertos (BOLO-61): `/api/styles` añade `concerts` (futuros, con subestilos) a cada estilo; el filtro de la agenda muestra «Metal (0)» deshabilitado.
- Ficha de concierto (BOLO-89): `/conciertos/:slug` y `/en/conciertos/:slug` (el Worker inyecta metas + JSON-LD `MusicEvent`/`Offer` con `worker/jsonld.js`, slug de `worker/concert-slug.js`, `repository.getConcert`/`listAllConcerts`), `GET /api/concerts/:slug`, `web/src/render.js` (`renderConcertCard`, enlace `.concert-link`); sitemap con `lastmod = checked_on`. Regla del slug y de las ofertas en `data/README.md`.
- Tarjeta compacta (BOLO-67): acción primaria visible (Entradas, si no Ficha, si no Cómo llegar) + menú «⋯» en todos los anchos (`web/src/actions-menu.js`, botón disclosure `aria-expanded`/`aria-controls`, sin `role="menu"`) con Cómo llegar, calendario (.ics y Google, grupo `role="group"`) y Compartir; con más de un mes la lista se agrupa en `li.month-group` con `h3.month-heading` sticky. En 375 px la tarjeta media baja de ~462 px a ~197 px.
- HTML nativo (BOLO-93): `web/src/native-ui.js` (`openPopover`/`closePopover`/`initPopover`, degradación con `hidden` + `data-popover-open` si no hay Popover API; invokers `command`/`commandfor` con fallback por click). Menú «⋯» = `ul[popover=auto]` + `popovertarget` (Esc, clic fuera y exclusividad nativos; `toggle` sincroniza `aria-expanded`), anclado por CSS (`anchor-scope`/`anchor-name`, sin style inline por la CSP, con `@supports`); toast y aviso de analítica = `popover=manual` (se apilan sin solaparse por `--consent-h`); Compartir sin `navigator.share` abre un `<dialog>` por tarjeta (`${anchor}-compartir`, fuera del popover, `command="show-modal"`). Tests con `tests-js/helpers/popover-polyfill.js` (happy-dom no trae popover). Sin verificar en navegador real: foco/anclaje (pendiente `npm run test:e2e`).
- Accesibilidad (BOLO-96): `/accesibilidad` (declaración de conformidad parcial WCAG 2.2 AA; front `web/src/accessibility-view.js`, textos en los locales, URLs en `web/src/shared/accessibility.js`; el Worker la sirve con `run_worker_first`, metas en `seo.js` e indexable en el sitemap; enlace en el pie). Tests e2e en `e2e/` (Playwright + axe, `playwright.config.js`: `wrangler dev --local` en el 8787, 4 proyectos claro/oscuro x escritorio/móvil): `npm run test:e2e` (antes `npm run test:e2e:install`), no entran en `npm test`. Job `a11y` del CI (bloquea `deploy`). Revisión manual: `docs/accesibilidad-revision-manual.md`. Regla de nombres accesibles: las acciones de cada concierto incluyen grupo, sala, ciudad y fecha y empiezan por el texto visible (WCAG 2.5.3); prev/next del calendario nombran el mes destino. `worker/index.js` solo exporta funciones y el DO (workerd local rechaza otras constantes): `CACHE_CONTROL` vive en `worker/cache-control.js`.
- Perfil de grupo (BOLO-71): campos opcionales `bio` (`es`/`en`, máx. 200) y `social` (claves y hosts permitidos) validados en `src/concerts.py` y filtrados en `worker/band-profile.js` (`sanitizeProfile`, expuestos en `/api/bands/:slug` con `website: null`, `social: {}`, `bio: null` por defecto); el front (`renderBandCard`, `band-avatar.js`) pinta avatar con iniciales (clases `hue-N`), bio por idioma y enlaces. Sin foto ni embed. Ningún grupo tiene datos aún.
- SEO multidioma (BOLO-72): el idioma va en la URL (ES sin prefijo, EN bajo `/en/...`; `web/src/shared/paths.ts`: `stripLangPrefix`/`localizePath`, `localHref` en `i18n.js`); el Worker pone `<html lang>`, canonical por idioma, `hreflang` es/en/x-default y metas EN (desde `en.json`), el sitemap lleva `xhtml:link`, `/` y `/en` inyectan en `<noscript>` los próximos conciertos (`homeNoscript`) y el aviso por idioma del navegador es un toast en `/` (`language-suggestion.js`), sin redirecciones. `/en/api/*` no existe.
- Navegación instantánea (BOLO-90): `GET /speculationrules.json` (`worker/speculation-rules.js`, prerender de fichas) anunciado con la cabecera `Speculation-Rules` en el HTML (sin script inline); `web/src/view-transition.js` (View Transition de mismo documento tarjeta -> ficha, nombres por JS solo en la tarjeta pulsada, sin soporte/`reduce` = camino normal), `prerender.js` (`whenActivated` difiere consentimiento y analítica mientras `document.prerendering`); sin `unload` por bfcache. Prerender con `eagerness: conservative`; limite: el SPA intercepta los clics en `a[data-link]`, asi que el prerender solo ayuda a navegaciones reales; la View Transition solo se aplica a clics en tarjeta (`navigate` con `from`).
- Herramientas (BOLO-95): Oxlint (`npm run lint`, `.oxlintrc.json`), Oxfmt solo en TS y config nuevos (`npm run format:check`), TypeScript estricto sin `any` (`tsconfig.json`, `npm run typecheck`; ya en TS `web/src/format.ts` y `web/src/shared/paths.ts`, los imports llevan `.ts`), `npm run check` (lint+tipos+tests+build) y hook `.githooks/pre-commit` activado por `prepare`. Vite+ y Vitest browser mode no adoptados: `docs/adr/0002-herramientas.md`.
- Seguridad del front (BOLO-98): `worker/security-headers.js` pone CSP (Report-Only por defecto, `vars.CSP_MODE="enforce"` en `wrangler.jsonc` para aplicar) y cabeceras a TODA respuesta (`run_worker_first: ["/*"]`), `POST /api/csp-report` (`worker/csp-report.js`, solo log sin datos personales); regla: nada inline (ni script, ni style, ni `on*`), vigilada por `tests-js/no-unsafe-dom.test.js`. Detalle y paso a enforce en `docs/seguridad-front.md`.
- Feeds iCal (BOLO-77): `/ical/bands/:slug.ics` y `/ical/favorites.ics?g=a,b` (`worker/ical.js`, `buildFeed`; UID = slug de la ficha, cancelados con `STATUS:CANCELLED` 30 días, `ICAL_CACHE_CONTROL`, `Disallow: /ical/`); botón «Suscribirse al calendario» (`web/src/subscribe.js`, `shared/ical.js`) en la ficha del grupo y en `/favorites`. Ver `data/README.md`. Sin verificar en clientes reales.
- Formularios de feedback (BOLO-79): `POST /api/feedback` (`worker/feedback.js`: `validateFeedback`, `verifyTurnstile` falla cerrado sin `TURNSTILE_SECRET`, `deliverFeedback` a `FEEDBACK_WEBHOOK_URL` con etiqueta `feedback-usuario` o solo log sin datos personales); front `web/src/feedback-form.js` + `turnstile.js` (script externo solo al abrir el formulario, `TURNSTILE_SITE_KEY` en `site.js`, vacía = sin widget), ruta `/sugerir` (noindex, `run_worker_first`; el buscador y el pie enlazan a ella) y «Reportar error» en el menú ⋯ (dialog por tarjeta). La CSP admite `https://challenges.cloudflare.com`. Pendiente: claves Turnstile, crear el ticket desde el webhook y límite de frecuencia.
- Selects de filtros (BOLO-94): `appearance: base-select` en `.filter select` y `::picker(select)` solo dentro de `@supports (appearance: base-select)` (`web/src/styles.css`); sin soporte, select nativo. Sin verificar en navegador real (Chrome 135+).
- Microinteracciones (BOLO-101): bloque final de `web/src/styles.css`, solo CSS y dentro de `prefers-reduced-motion: no-preference` (`animation-timeline` bajo `@supports`; `@starting-style`/`allow-discrete` en popovers y dialog; solo opacity/translate/box-shadow, sin cambios de caja). Test `tests-js/microinteractions-css.test.js`. Sin verificar en navegador real.
- Festivales (BOLO-80, MVP): `data/festivals.json` + `src/festivals.py`/`worker/festivals.js`, campo opcional `festival` (slug) en conciertos, `GET /api/festivals[/:slug]` y `/api/concerts?festivals=include|exclude|only`, ruta `/festivals/:slug` (`festival-view.js`), checkbox «Incluir festivales» (`?festivals=0`, `hasFestivals` en `filters.js`) y enlace en la tarjeta. Sin datos reales, sin sitemap/JSON-LD ni openapi aún (ver `notas/plan.md`).
- Design tokens (BOLO-92): fuente única en `tokens/*.tokens.json` (DTCG, colores en oklch, oscuro en `$extensions.mode.dark`); `scripts/build-tokens.mjs` (`npm run build:tokens`, corre antes de `test` y `build`) genera `web/src/tokens.generated.css` (`@layer tokens`, ignorado por git) que `styles.css` importa; los nombres de las custom properties no cambian. `scripts/color.mjs` convierte oklch/hex; `tests-js/tokens-no-hardcode.test.js` impide literales nuevos de color/tamaño (baseline `tests-js/tokens-baseline.json`, regenerar solo para encogerlo con `node scripts/update-tokens-baseline.mjs`). Página interna `/design` (`design-view.js`, noindex, fuera del sitemap, `Disallow` en robots). Pendiente: migrar los literales del baseline, tokens de duración/easing, modo oscuro manual.
- `docs/openapi.yaml`: contrato OpenAPI 3.1 de la API (BOLO-43)
- Verificación de entradas (BOLO-85): `src/ticketing.py` (extractores por ticketera, validación cruzada, `apply_verification`) y `src/ticket_monitor.py` (CLI `python3 -m src.ticket_monitor`, informe de % enlaces válidos/precios verificados); campo opcional `ticket_check` por concierto (`broken`/`mismatch` ocultan «Entradas»); campo opcional `price.fees` (importe de gastos) y, solo para HFMN Crew, lectura del precio del texto visible si no hay JSON-LD; precio con más de 14 días = «Precio por confirmar». Fixtures sintéticos en `tests/fixtures/ticketing/`. BOLO-102: `unwrap_affiliate` limpia enlaces de afiliado/seguimiento, campo opcional `ticket_note` (`not_on_sale_yet`/`no_official_seller`/`free`/`door_only`, obligatorio en conciertos futuros sin `ticket_url`, validado en `src/concerts.py` y `worker/concerts.js`), `ticket_monitor --write` rellena también la hora que falte y el workflow `recomprobar-entradas.yml` abre un PR en `bot/recomprobar-entradas` (nunca push a `main`; el repo debe permitir a Actions crear PRs). BOLO-103: Entradas.com es proveedor «manual» (`--offline` con páginas guardadas a mano, sin saltar su bloqueo) y el informe del monitor añade `expiring_prices` (precios que caducan en <=7 días) y `no_price` (futuros con `ticket_url` sin precio ni motivo). BOLO-84: `apply_verification` rellena también `doors` (sin sobrescribir), `extract` lee «Puertas/Inicio HH:MM» del texto visible si el JSON-LD no los trae, el informe añade `doors_only` y el front no muestra «Hora por confirmar» si hay `doors`. Detalle en `data/README.md`.
- Área metropolitana (BOLO-58): campo opcional `area` por concierto (`src/concerts.py`, `worker/concerts.js`); `/api/concerts?city=` y el filtro del front agrupan por `area ?? city`; etiqueta «X y área metropolitana» (`metroArea`) solo si el área agrupa municipios distintos. Ver `data/README.md`.
- Cerca de mí y mapa (BOLO-74, MVP): `data/venues-coords.json` (coordenadas por `city`, validadas en `src/venues.py` y `worker/venues-coords.js`, fijadas SIN contraste online; ver `data/README.md`); `/api/concerts` añade `lat`/`lon` (o `null`); `web/src/nearby.js` (haversine, radios 25/50/100, `?near=<ciudad>&r=`; la geolocalización solo tras pulsar el botón, en memoria, nunca en URL/localStorage/Worker; `Permissions-Policy: geolocation=(self)`) y `web/src/concert-map.js` (mapa SVG propio sin contorno ni tiles, un pin por ciudad, `?view=map`, seleccionar ciudad filtra la lista sin ir a la URL). Sin verificar en navegador real (pendiente `npm run test:e2e`).
- Estados e historial (BOLO-75): `status` admite `confirmed`/`venue_changed` (con `previous_venue`) además de los anteriores; campo opcional `history` (máx. 10) en `src/concerts.py`/`worker/concerts.js`; la tarjeta muestra «Actualizado el…» y la ficha el historial (`<details>`); `python3 -m src.changes --base <ref|dir> [--apply]` calcula y registra cambios (no corre en CI). Las alertas push/email NO están implementadas: solo propuesta en `docs/alertas-favoritos-propuesta.md`. Ver `data/README.md`.
- Grupos de la portada (BOLO-59): con cualquier filtro (ciudad, mes, estilo, q, fav) o día seleccionado, el bloque «Grupos» solo lista los grupos con conciertos en el listado visible (`bandsWithConcerts` en `filters.js`, `onVisible` de `renderList`, título `bandsHeadingFiltered`); con 0 grupos pinta «0 grupos» sin lista; sin filtros es el directorio completo.
- Notas de concierto (BOLO-83): campo opcional `notes` (texto plano, máx. 200, sin `<`/`>`) validado en `src/concerts.py` y `worker/concerts.js` y pintado en `render.js` (`.notes`); ver `data/README.md`.
- Fuente y comprobación (BOLO-78): cada tarjeta y la ficha muestran `.provenance` («Comprobado el … · Fuente: host (agregador|fuente directa)», con aviso si pasa de 14 días); `web/src/source-kind.js` (`AGGREGATOR_HOSTS`, `sourceKind`, `sourceHost`) clasifica; `.updated-on` solo si hay `history`. Solo front.
- `tests-js/` tests de JS (vitest; los del DOM con happy-dom)
- `data/` datos recopilados por el investigador (JSON con fuente y fecha de comprobación)
- `web/` front en ES modules (Vite, `root: web`): `index.html`, `public/` (favicon, iconos, manifest y og-image, copiados tal cual a `dist/`) + `src/` (api, view, render, format, i18n con i18next,
  language-switcher, router, head) y `src/locales/{es,en}.json` (textos de la UI; ES por defecto);
  Rutas del front (History API, `router.js`): `/`, `/bands/:slug`, `/styles/:slug`, `/conciertos/:slug`, `/favorites`, `/metrics`, `/accesibilidad`; el Worker sirve `index.html` en ellas
  (`run_worker_first` en `wrangler.jsonc`) y `head.js` pone título y metas por ruta. `npm run build` lo construye en `dist/`. Nada de `innerHTML` con datos ni `<script>` inline.
- Buscador (BOLO-73): `web/src/search.js` (puro: `normalize`, `buildIndex`, `search`, `matchesQuery`, `readQuery`) y `web/src/search-box.js` (combobox ARIA sobre grupos, salas y ciudades, tolerante a tildes); `?q=` compartible en la agenda (filtro en `filters.js`); sin resultados enlaza a «Sugiere un grupo» (issues de GitHub, `ISSUES_URL`). Solo front, sin API nueva.
- Cabecera (BOLO-66): marca `a.brand` enlazada a `/` fuera del `h1`, nav «Conciertos» + «Mis favoritos» con `aria-current="page"` (`web/src/site-nav.js`, `markCurrentNav`).
- `docs/plantilla-alta-grupo.md`: plantilla de ticket «Añadir grupo» (slug, estilos, 2 fuentes por concierto, homónimos)
- ADR de arquitectura de render (BOLO-87, propuesto): docs/adr/0001-arquitectura-render.md
- `notas/` planes y registros de los agentes

## Publicación
Automática: el job `deploy` de `.github/workflows/ci.yml` corre en cada push a `main`, tras pasar `tests`:
`npm ci` → `npm run build` → `npx wrangler deploy`. Necesita los secretos del repo `CLOUDFLARE_API_TOKEN` y
`CLOUDFLARE_ACCOUNT_ID`. En los PR no se despliega.

Manual (respaldo, desde local): `scripts/publish.sh` (`scripts/publicar.sh` se mantiene como alias por compatibilidad):
`python3 -m pytest -q` → `npm ci` → `npm test` → `npm run build` (→ `dist/`) → `npx wrangler deploy`
(Worker `worker/index.js` + assets de `dist/`, según `wrangler.jsonc`).
Requisitos: Python 3.12 y Node (versión en `.nvmrc`). En local: `npm ci`, `npm test`, `npm run dev` (build + `wrangler dev`).
Web: https://bolometro.agentes-lab.workers.dev
