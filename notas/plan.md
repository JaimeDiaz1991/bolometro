# Plan BOLO-96: Accesibilidad WCAG 2.2 AA en CI y declaración (EAA)

## Objetivo
Medir y garantizar WCAG 2.2 AA con e2e Playwright + axe en CI, corregir los nombres accesibles y el contraste pendientes (BOLO-60/66) y publicar una página `/accesibilidad` con la declaración (conformidad parcial).

## Estado actual (comprobado)
- `web/index.html:51` ya tiene un único `<h1 data-i18n="heading">` que `head.js` reescribe por ruta, y `app.js` le da el foco al navegar: la parte del h1 de BOLO-66 parece resuelta. Se verifica en el paso 8 y no se toca salvo que falle.
- Nombres accesibles actuales: `shareFor` = «Compartir concierto: {{city}}, {{date}}», `addToCalendarFor`, `googleCalendarFor` (`render.js:50,80,85`). No incluyen grupo ni sala.
- Calendario (`calendar-render.js`): ya tiene `aria-pressed` y `aria-current="date"` en los días y `aria-label` en prev/next. Falta comprobar que `aria-pressed` solo va en celdas que son botones y que `aria-current` no pisa el nombre.
- `.filter-fav` no tiene estilo `:disabled`. `.clear-filters:disabled` usa `opacity: 0.5`, que suspende el contraste (`styles.css:183`).
- No encuentro en `web/src` ningún menú «⋯» ni `<dialog>`. Hay que confirmar si existen (por ejemplo, creados en `share.js`) antes de escribir sus snapshots ARIA. Si no existen, el snapshot cubre lo que haya (botón Compartir y fallback de copiar enlace) y se anota en la checklist.
- Rutas: el Worker sirve el SPA en `/bands/*`, `/styles/*`, `/conciertos/*`, `/favorites` y `/metrics` (`run_worker_first` en `wrangler.jsonc`, `worker/index.js`, `seo.js:pageMeta`). `/accesibilidad` no existe.
- `vitest.config.js` solo incluye `tests-js/**/*.test.js`, así que los specs de Playwright van en otra carpeta sin tocar `npm test`.

## Decisiones
- Servidor e2e: `wrangler dev` (puerto fijo 8787, `--local`, sin red). Es la única opción que ejecuta el Worker real: `/api/*` con datos de `worker/data-index.generated.js`, inyección SEO de `/bands/:slug` y `/conciertos/:slug`, y `run_worker_first`. `vite preview` no serviría porque no tiene la API ni el fallback de rutas.
- Hay que comprobar que `wrangler dev` arranca en CI sin credenciales (modo local). Playwright `webServer: { command: "npm run build && npx wrangler dev --local --port 8787", url: ..., reuseExistingServer: !process.env.CI }`.
- Specs en `e2e/*.spec.js` y config en `playwright.config.js` (`testDir: "e2e"`). Esa carpeta no coincide con el `include` de vitest.
- Dependencias con versión exacta (sin `^`): `@playwright/test` y `@axe-core/playwright`. El implementador toma las últimas estables con `npm view` y las fija. Si `@axe-core/playwright` no trae el `axe-core` ya fijado (4.14.1), hay que revisar el solapamiento y usar `overrides` o la versión compatible.
- Contacto de la declaración: enlace al issue tracker de GitHub del repo (`https://github.com/<owner>/<repo>/issues/new`). Sin correos. El implementador obtiene la URL con `git remote get-url origin` y la deja como constante en `web/src/site.js` (`ISSUES_URL`).

## Pasos (cada uno verificable)

1. Locales y nombres accesibles (BOLO-60). En `es.json` y `en.json`:
   - `shareFor`: «Compartir concierto de {{band}} en {{venue}}, {{city}}, {{date}}».
   - Mismo patrón para `addToCalendarFor` y `googleCalendarFor`.
   - `render.js`: pasar `band` (nombre del grupo; en la vista agregada `c.band.name`, en la de grupo el nombre de la ficha) y `venue`, con fallback sin sala.
   - Test: ajustar `tests-js/share-render.test.js` y los de render o calendario que comparan `aria-label`. Buscar con `grep -rn "shareFor\|addToCalendarFor\|googleCalendarFor\|aria-label" tests-js`. Añadir un caso que verifique el ejemplo literal «Compartir concierto de Ginebras en La Riviera, Madrid, jueves 4 de marzo de 2027».
   - Incluir el texto visible en el nombre accesible (WCAG 2.5.3 Label in Name): el nombre debe empezar por «Compartir» o contener «Compartir».
2. Calendario. En `calendar-render.js` y los locales:
   - prev/next con nombres que incluyan el mes destino («Mes anterior: febrero de 2027»).
   - `aria-pressed` solo en días con conciertos (botones).
   - `aria-current="date"` en el día de hoy.
   - Test en `tests-js` sobre calendar-render con happy-dom.
3. Contraste de «Solo favoritos» deshabilitado. En `styles.css`: `.filter-fav:disabled` con colores sólidos (sin `opacity`) y contraste de texto mínimo 4.5:1 en claro y oscuro, usando variables de tema. Revisar de paso `.clear-filters:disabled`. Test: axe lo cubre en el paso 7. Añadir un test vitest que lea el CSS y compruebe que no se usa `opacity` en los `:disabled` (frágil, opcional).
4. Página `/accesibilidad` en el front.
   - `router.js`: `parseRoute` devuelve `{ name: "accessibility" }`.
   - `app.js`: `renderRoute` pinta un módulo nuevo `web/src/accessibility-view.js` (sin `innerHTML`).
   - El contenido sale de `locales/{es,en}.json` y se pinta con el `<h1>` de la ruta (`head.js`):
     - Estándar: WCAG 2.2 AA (EN 301 549, EAA).
     - Estado: conformidad parcial hasta completar la revisión manual.
     - Qué se ha verificado: axe en CI y las rutas clave.
     - Limitaciones conocidas: lista editable en los locales. Redactar a partir de lo que encuentren la checklist y axe.
     - Fecha de la declaración (usar `BUILD_INFO.date` o una constante).
     - Contacto: enlace a `ISSUES_URL`.
     - Enlace a `docs/accesibilidad-revision-manual.md`, si es público en el repo.
   - `head.js`: título y metas ES/EN para la ruta.
   - Tests: ampliar `tests-js/router.test.js` (`/accesibilidad` y `/accesibilidad/`) y añadir `tests-js/accessibility-view.test.js` (h1, enlace de contacto https sin `mailto:`, ES y EN).
5. Pie de página. `site-footer.js`: añadir `<a href="/accesibilidad" data-link>` con texto i18n («Accesibilidad»). Que `markCurrentNav`/`aria-current` lo contemple. Test en el de footer existente.
6. Worker y SEO.
   - `wrangler.jsonc`: añadir `/accesibilidad` y `/accesibilidad/` a `run_worker_first`. Actualizar el comentario de arriba.
   - `worker/index.js`: añadir la ruta SPA con `pageMeta({ route: "accessibility" })`. Indexable.
   - `worker/seo.js`: título, descripción y canonical `${SITE_ORIGIN}/accesibilidad`. Añadir la URL al sitemap, sin `lastmod` o con la fecha de build.
   - Tests: ampliar los de `worker/seo` y `worker/index` en `tests-js` (200, canonical, sitemap con `/accesibilidad`, sin `noindex`).
   - Revisar que la regex `spa` de `handle` y `run_worker_first` queden consistentes. Hay un test que compara ambos, si existe.
7. Infraestructura Playwright.
   - `package.json`: scripts `test:e2e` (`playwright test`) y `test:e2e:install` (`playwright install --with-deps chromium`). Solo Chromium. No lo añadas a `pretest`.
   - `playwright.config.js`: `webServer` con `wrangler dev`; proyectos `desktop-light`, `desktop-dark`, `mobile-light` y `mobile-dark` (viewport 1280x800 y 390x844; `colorScheme: "light"` o `"dark"`); `reducedMotion: "reduce"`; fixar `timezoneId: "Europe/Madrid"`; `retries: 1` en CI; reporter `html` + `list`.
   - `.gitignore`: `playwright-report/`, `test-results/`.
   - Helper `e2e/helpers/axe.js` con `AxeBuilder.withTags(["wcag2a","wcag2aa","wcag21aa","wcag22aa"])` y una función `expectNoSeriousViolations(page)` que falla si hay violaciones con impacto `serious` o `critical`. Las `moderate` y `minor` se imprimen como anotación.
   - `e2e/a11y.spec.js`: recorre `/`, `/bands/<slug>`, `/styles/<slug>`, `/favorites` (sembrar `localStorage` con un favorito antes de cargar), `/conciertos/<slug>` y `/accesibilidad`.
     - Los slugs salen de la API real (`request.get("/api/bands")`, `/api/concerts`) en `beforeAll`, para no fijar datos.
     - Espera a `aria-busy="false"` antes de analizar.
     - Variante con el banner de consentimiento visible (sin consentimiento guardado).
   - `e2e/helpers/`: otro helper para fijar el consentimiento en `localStorage` y que no tape el contenido cuando no se prueba el banner (leer la clave en `web/src/consent.js`).
8. Snapshots ARIA (`toMatchAriaSnapshot`) en `e2e/aria.spec.js`, solo en el proyecto desktop-light.
   - Tarjeta de concierto (`.concert`), calendario, filtros (`form[role=search]`), menú «⋯» y diálogo de compartir, según lo que exista (ver Estado actual).
   - Los snapshots son inline o en `e2e/__snapshots__`. Usar patrones regex para fechas, precios y nombres que cambian con los datos (`/Compartir concierto de .+/`).
   - Verifica aquí también que hay un solo `h1` por ruta y que el foco va al h1 al navegar por enlace (estado BOLO-66). Si no cumple, corregir.
9. Tests automatizables de la checklist manual, en `e2e/target-size.spec.js` y `e2e/focus.spec.js`.
   - Áreas táctiles (WCAG 2.5.8): para cada `button`, `a`, `[role=button]` e `input` visibles, `boundingBox()` con ancho y alto mayores o iguales a 24 px (los enlaces en línea dentro de texto quedan exentos: excluir `p a`, `li > a` en texto corrido; documentar la regla de exclusión). Móvil y escritorio. Axe ya trae `target-size` en wcag22aa, así que este test sirve de comprobación explícita y legible.
   - Foco no oculto (2.4.11): con el banner de analítica visible, tabular por todos los elementos enfocables (máx. 60) y verificar que cada `document.activeElement` no queda cubierto por el banner (`elementFromPoint` en el centro, o bounding box fuera del banner). Si el banner es `position: fixed`, comprobar `scroll-padding-bottom` o corregir el CSS.
   - Reflow a 320 px de ancho (equivalente a zoom 400%): sin scroll horizontal (`scrollWidth <= clientWidth`) en `/` y `/conciertos/:slug`.
10. Checklist manual en `docs/accesibilidad-revision-manual.md`: foco visible y orden, VoiceOver (Safari/macOS e iOS), NVDA (Firefox/Chrome Windows), zoom 400% y reflow, áreas táctiles 24x24, foco no tapado por el aviso de analítica, claro/oscuro, `prefers-reduced-motion`, idioma ES/EN, teclado (sin trampas, Escape en diálogos). Cada punto con rutas, pasos, resultado esperado y casilla para fecha y revisor (sin nombres personales). Indicar qué casos cubre ya un test automático (pasos 7 a 9).
11. CI. En `.github/workflows/ci.yml`, job nuevo `a11y` (nombre `a11y`, `timeout-minutes: 15`) con las mismas acciones fijadas por SHA que `tests`.
    - Pasos: checkout, setup-node, `npm ci`, `npx playwright install --with-deps chromium` (cachear `~/.cache/ms-playwright` con `actions/cache` fijado por SHA, opcional), `npm run test:e2e`.
    - Subir `playwright-report/` como artefacto si falla (acción fijada por SHA; el implementador copia el SHA de una versión vigente).
    - Si falla un test, falla el job.
    - `deploy` pasa a `needs: [tests, a11y]` para que no se despliegue con violaciones.
    - No tocar `npm test`. Verificar que `npm test` no recoge `e2e/` (include de vitest).
12. Documentación. Actualizar `CLAUDE.md`: sección Estructura con `e2e/`, `playwright.config.js`, `/accesibilidad` (front, Worker, sitemap), `docs/accesibilidad-revision-manual.md`, el job `a11y` y la regla de nombres accesibles. Actualizar la lista de rutas del front y de `run_worker_first`. Actualizar `docs/openapi.yaml` solo si cambia la API (no cambia). Actualizar el README si lista scripts.

## Tests que demuestran que funciona
- `npm test` (vitest): nombres accesibles, calendario, router, vista de accesibilidad, footer, SEO y sitemap del Worker, locales ES/EN con las mismas claves.
- `python3 -m pytest -q`: sin cambios, debe seguir verde.
- `npm run build && npm run check:worker`.
- `npm run test:e2e`: axe sin violaciones serious/critical en 6 rutas x 4 proyectos, snapshots ARIA, áreas táctiles, foco con banner, reflow 320 px.
- Prueba negativa manual del implementador: romper a propósito un contraste, ver el job fallar y revertir.

## Datos de internet
No hacen falta. El investigador no interviene. Los e2e usan los datos reales ya en `data/` vía el índice generado, sin red. No hay fuentes externas que citar, salvo las referencias normativas (WCAG 2.2 y EN 301 549) en la declaración.

## Riesgos y dudas abiertas
- Menú «⋯» y diálogo de compartir: no los he localizado en `web/src`. Si no existen, el snapshot cubre solo los controles reales, o el programador debe preguntar si se esperan componentes nuevos (fuera de alcance).
- `wrangler dev` en CI: puede pedir login o tardar en arrancar (timeout del `webServer` a 120 s). Alternativa de respaldo: `vite preview` más un servidor Node que reutilice `handle()` de `worker/index.js` con un `env.ASSETS` sobre `dist/`.
- El resultado de axe puede revelar violaciones adicionales (contraste del tema oscuro, `aria-label` en `role=group`, `aria-pressed` con `aria-label` en favoritos). Cada hallazgo serious/critical se corrige en el mismo PR. Las `moderate` van a «Limitaciones conocidas» de la declaración.
- «Conformidad parcial»: el texto lo valida una persona. No afirmar conformidad total hasta cerrar la checklist manual. Posible revisión legal del texto.
- Descarga de Chromium (~150 MB) en cada ejecución de CI: cachear.
- Versión exacta de `@axe-core/playwright`: puede traer su propio `axe-core`, distinto del 4.14.1 usado en vitest. Aceptable si no rompe, o fijar con `overrides`.
- `VERSION` y push los gestiona el despachador, no el implementador.
