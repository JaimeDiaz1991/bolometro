# Plan BOLO-35: SEO y metadatos por grupo (title, description, Open Graph, sitemap)

## Objetivo
Que cada `/bands/:slug` (y `/styles/:slug`) sirva en el HTML inicial title, description, canonical y og:*/twitter:* únicos (inyectados por el Worker, sin depender de JS), y que existan `/sitemap.xml` generado desde `repository.js` y `/robots.txt` con `Sitemap:`.

## Estado actual (verificado)
- `web/src/head.js` ya pone por ruta (en cliente) title, description, og:title/description/url, twitter:title/description, canonical y h1. Es único por grupo (`bandTitle`/`bandDescription` con el nombre), en ES/EN. Limitaciones:
  - `web/index.html` NO tiene `<link rel="canonical">` (head.js usa `?.`, así que no hace nada en producción; solo el test lo tiene en su fixture).
  - `og:image` y `og:locale`, `og:type`, `og:site_name` son fijos; `og:url` y `twitter:*` en el HTML estático apuntan a `/`.
  - Los crawlers sociales no ejecutan JS: ven siempre las metas de la home.
- `worker/index.js` (`handle`): para `/`, `/bands/x`, `/styles/x` devuelve `env.ASSETS.fetch("/")` (el `index.html` tal cual). `wrangler.jsonc` tiene `run_worker_first: ["/api/*","/bands/*","/styles/*"]` (la `/` la sirve directamente el asset).
- `web/public/` no tiene `robots.txt` ni sitemap. `ORIGIN` está duplicado en `head.js`.
- Los datos (`bands`, `styles`) llegan por `worker/repository.js` (`listBands`, `getBand`, `listStyles`).
- Regla: código del Worker en inglés y ASCII (`tests-js/english-code.test.js`); nada de `innerHTML` con datos; sin `<script>` inline.

## Decisiones de diseño
1. Inyección en el Worker (no en build): el sitemap y las metas dependen de los datos que ya tiene el Worker, y así no hay segundo generador. Se usa `HTMLRewriter` (disponible en Workers; en vitest/Node no existe, ver riesgos) o, más sencillo y testeable, reemplazo de texto sobre el HTML (`await res.text()`) con marcadores. Recomendado: **marcadores en `web/index.html`** y sustitución de cadenas con escape HTML, porque es puro y testeable en Node.
2. Nuevo módulo `worker/seo.js` (inglés, ASCII, puro): 
   - `escapeHtml(s)` (`& < > " '`).
   - `pageMeta({ route, band|style, origin })` -> `{ title, description, url, ogType }` con los mismos textos ES que `es.json` (el HTML para crawlers va en español, como ya dice el comentario de index.html). Para no duplicar cadenas: el Worker no importa i18next; se definen plantillas en `seo.js` y un test comprueba que coinciden con `es.json` (`bandTitle`, `bandDescription`, `styleTitle`, `styleDescription`).
   - `renderHead(html, meta)` -> sustituye `<title>`, `meta[name=description]`, `og:title`, `og:description`, `og:url`, `twitter:title`, `twitter:description` y añade/rellena `<link rel="canonical">`. Descripción de grupo: texto de `bandDescription` (opcional: añadir próximo concierto si lo hay, p. ej. «Próximo: 12 jun, Madrid»; mantenerlo corto, <= 160 caracteres).
   - `buildSitemap({ origin, bands, styles })` -> XML con `/`, `/bands/:slug`, `/styles/:slug` (slugs con `encodeURIComponent`, XML escapado) y `<lastmod>` = `updated_on` del grupo si existe (la home: la fecha más reciente).
   - `ROBOTS` texto: `User-agent: *`, `Allow: /`, `Disallow: /api/`, `Sitemap: <origin>/sitemap.xml`.
3. Origen: constante única `SITE_ORIGIN = "https://bolometro.agentes-lab.workers.dev"` en `worker/seo.js`; para evitar divergir con `head.js`, un test comprueba que ambos coinciden. (Alternativa: derivar de `url.origin`; descartada para el canonical porque con dominio custom/preview daría duplicados. Decisión abierta.)
4. Slug desconocido en `/bands/xyz`: se sirve el index con metas genéricas (como hoy; el front pinta el 404) y, si es posible, status 404 con `noindex`? Mantener 200 + metas de home + `<meta name="robots" content="noindex">` para no cambiar el contrato actual (el front hace su 404). Decisión: 200 con noindex.
5. `run_worker_first` en `wrangler.jsonc`: añadir `/sitemap.xml` y `/robots.txt` (el Worker los genera; no poner archivo estático `robots.txt` en `web/public` para evitar dos fuentes de verdad). `/` no hace falta (home con metas fijas del index).
6. Cabeceras: sitemap `application/xml; charset=utf-8`, robots `text/plain; charset=utf-8`; ambos con `cache-control` igual que `CACHE_CONTROL` y ETag/304 reutilizando `etagOf`/`matchesEtag` (BOLO-34). El HTML inyectado: conservar las cabeceras del asset y quitar `content-length`/`etag` del asset (el cuerpo cambia) o recalcular ETag con `etagOf`; `content-type` html.
7. Front (`head.js`): sigue aplicando las metas tras la navegación SPA y el cambio de idioma. Añadir `<link rel="canonical" href="https://.../">` a `web/index.html` para que `head.js` lo actualice de verdad. Importante: al cargar la página directa en ES, el HTML ya viene correcto y `head.js` solo repite; en EN se sobrescribe en cliente (aceptado). Las metas de `og:image` se mantienen (la misma imagen para todos; imagen por grupo queda fuera de alcance).
8. `og:type`: `website` para home y estilos; `music.musician` no es necesario (mantener `website`, simple).

## Pasos (cada uno verificable)
1. `web/index.html`: añadir `<link rel="canonical" href="https://bolometro.agentes-lab.workers.dev/">` junto a las metas. Verificar con `tests-js/static-assets.test.js` / test nuevo que existe.
2. Crear `worker/seo.js` con `escapeHtml`, `pageMeta`, `renderHead`, `buildSitemap`, `ROBOTS_TXT`/`buildRobots`. Tests unitarios (paso 5).
3. `worker/index.js`: en la rama SPA, para `/bands/:slug` y `/styles/:slug` pedir el asset, leer el texto, obtener el grupo/estilo con `repository` (decodificar slug con try/catch), aplicar `renderHead` y devolver `Response` con las cabeceras adecuadas; `HEAD` sin cuerpo. Home: sin cambios (o canonical ya está en el HTML).
4. `worker/index.js`: rutas `GET|HEAD /sitemap.xml` y `/robots.txt` (otros métodos -> 405 con `allow`). Actualizar el comentario de cabecera del Worker.
5. Tests nuevos (ver abajo) y `wrangler.jsonc` con `run_worker_first` ampliado (comprobado por `tests-js/build-config.test.js` si lo valida; ajustarlo).
6. `npm test`, `python3 -m pytest -q`, `npm run build`, `npm run check:worker`; prueba manual con `npm run dev`: `curl -s localhost:8787/bands/<slug> | grep -E "<title>|canonical|og:"`, `curl localhost:8787/sitemap.xml`, `curl localhost:8787/robots.txt`.
7. Actualizar `CLAUDE.md` (secciones `worker/` y estructura: inyección de metas, sitemap, robots) y `docs/plantilla-alta-grupo.md` (una línea: el sitemap incluye el grupo automáticamente; no hay que tocar nada más).

## Tests (vitest)
- `tests-js/seo.test.js` (puro, sin DOM): 
  - `escapeHtml` escapa `& < > " '`; un nombre como `Guns "N" <Roses> & Co` no rompe el atributo ni inyecta etiquetas.
  - `pageMeta` da title/description/url distintos para dos grupos y para estilos; coincide con las plantillas de `src/locales/es.json`.
  - `renderHead` sobre el `web/index.html` real: cambia `<title>`, description, og:title/description/url, twitter:title/description y canonical; deja intactos og:image, og:locale, etc.; no duplica etiquetas; idempotente.
  - `buildSitemap`: XML bien formado, contiene `/`, todos los `/bands/:slug` y `/styles/:slug` del repositorio de fixtures, URLs absolutas https, slugs escapados, `lastmod` con formato `YYYY-MM-DD`.
  - `buildRobots`: contiene `Sitemap: https://.../sitemap.xml` y `Disallow: /api/`.
- `tests-js/worker-seo.test.js` (con `handle`, `createRepository` de fixtures y un `env.ASSETS` falso que devuelve el `index.html` real):
  - `/bands/a` y `/bands/b` devuelven HTML con title y canonical distintos y con el nombre del grupo; `/styles/x` igual.
  - Nombre con comillas/`<` queda escapado en el HTML.
  - Slug desconocido: 200, metas de home y `noindex`; slug con `%` mal formado no lanza.
  - `/` sin cambios; `HEAD /bands/a` sin cuerpo; content-type html.
  - `/sitemap.xml`: 200, `application/xml`, ETag y 304 con `If-None-Match`, 405 en POST; incluye grupos y estilos de la repo inyectada.
  - `/robots.txt`: 200 `text/plain` con la línea `Sitemap:`.
  - `/api/*` sigue igual (los tests de BOLO-34 verdes).
- Test de consistencia: `ORIGIN` de `head.js` == `SITE_ORIGIN` de `seo.js`; `wrangler.jsonc` `run_worker_first` incluye `/sitemap.xml` y `/robots.txt`.
- `english-code.test.js` y `worker-architecture.test.js` (el Worker no conoce ningún grupo: `seo.js` solo usa el repositorio) siguen verdes.
- `head.test.js` actualizado: el `index.html` real contiene canonical.

## Datos externos
No hacen falta; el investigador no interviene.

## Riesgos y dudas abiertas
- `HTMLRewriter` no existe en vitest/Node: por eso se propone sustitución de texto sobre marcadores/regex en el HTML conocido. Riesgo: el HTML minificado de Vite (`dist/index.html`) cambia el orden o comillas de los atributos; mitigar con un test sobre la salida de `vite build` (o usando regex tolerantes por `name=`/`property=`) y que falle si no encuentra alguna etiqueta. Si se prefiere `HTMLRewriter`, probarlo solo con `wrangler dev`/dry-run (menos cobertura).
- Idioma: el HTML inyectado es siempre español (como las metas actuales); en EN `head.js` corrige en cliente. Hreflang/URLs por idioma quedan fuera de alcance.
- Origen fijo vs `url.origin`: ver decisión 3; si el usuario planea dominio propio, habrá que cambiar la constante en un solo sitio (más `head.js`).
- Caché: el HTML inyectado depende de datos que cambian solo con despliegue; se puede cachear con el mismo `CACHE_CONTROL`, pero un HTML con `max-age` puede retrasar cambios de assets con hash; usar `cache-control: public, max-age=0, must-revalidate` + ETag para HTML (valorar).
- 404 SEO: servir 200 con noindex para slugs desconocidos es un compromiso; devolver 404 real sería mejor SEO pero cambia el contrato actual (el front pinta el 404) y los tests de rutas; decisión abierta.
- Imagen OG por grupo y datos estructurados JSON-LD (MusicEvent) quedan como mejora posterior.
