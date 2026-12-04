# Plan BOLO-72: SEO multidioma (idioma en la URL, hreflang, noscript con listado)

## Objetivo
Que cada idioma tenga su URL (`/...` ES y `/en/...` EN) con `canonical` propio, `hreflang` recíprocos, sitemap con alternativas y un HTML sin JS que muestre el listado básico, sin romper los tests existentes.

## Decisiones (mínimo viable)
1. Prefijo `/en` para todas las rutas del front (`/en`, `/en/bands/x`, `/en/styles/x`, `/en/conciertos/x`, `/en/accesibilidad`, `/en/privacidad`, `/en/favorites`, `/en/metrics`). ES sigue sin prefijo (las URLs actuales no cambian, sin redirecciones). Se descarta `?lang=`: Google lo desaconseja. Se mantiene el segmento ES en `/conciertos` y `/accesibilidad` bajo `/en` (evita traducir slugs y duplicar `CONCERT_SEGMENT`).
2. La URL manda sobre `localStorage`: `/en*` => EN, el resto => ES. `bolometro.lang` solo sirve para la sugerencia de la raíz (punto 3) y se sigue escribiendo al cambiar de idioma.
3. Accept-Language / idioma del navegador: NO hay redirección automática (ni 301/302 en el Worker ni `replaceState`), porque Googlebot/cache compartida podrían ver un idioma u otro en la misma URL y el Worker no puede leer localStorage sin cookie. En `/` (solo ahí), sin elección guardada y con `navigator.language` `en*`, se muestra un aviso discreto (toast ya existente) «View this page in English» con enlace a `/en`. Cerrarlo o elegir idioma guarda la preferencia. Cada URL devuelve siempre el mismo idioma.
4. El selector de idioma navega a la misma ruta con/sin prefijo (`navigate`, conserva search y hash), en vez de solo repintar.
5. `canonical` autorreferente por idioma; `hreflang` `es`, `en` y `x-default` (apunta a la versión ES) en HTML (`<link rel="alternate">`) y en el sitemap (`xhtml:link`). Rutas noindex (`/favorites`, `/metrics`) y 404: sin hreflang.
6. `<html lang>` lo fija el Worker según la ruta (antes de que corra JS) y los metas EN usan los textos de `web/src/locales/en.json`.
7. Noscript con listado básico: en `/` y `/en` el Worker inyecta en `<noscript>` los próximos conciertos (fecha, grupo enlazado, ciudad, sala; máx. 50) más enlaces a grupos/estilos. En band/style/concert se mantiene el existente, localizado.
8. Los datos de la API no se traducen; solo la UI, metas y noscript. Nombre de estilo EN: `style.name.en ?? style.name.es ?? slug`.

## Pasos (cada uno verificable)
1. `web/src/shared/paths.js` (sin textos de UI): añadir `EN_PREFIX = "/en"`, `stripLangPrefix(pathname) -> { lang, path }` y `localizePath(path, lang)`. Puro, lo importan front y Worker.
2. `web/src/router.js`: `parseRoute` ignora el prefijo `/en` (`/en` => home, `/en/bands/x` => band). `navigate` y el click de `a[data-link]` no cambian. Test: tabla de rutas ES/EN, `/en/` con barra final, `/english` => notfound.
3. `web/src/i18n.js`: `languageFromPath(pathname)`; `initI18n` usa la URL como fuente de verdad (sustituye storage/navigator en `detectLanguage` para la ruta; se conserva `detectLanguage` para la sugerencia). `setLanguage` sigue guardando en storage y `<html lang>`.
4. Enlaces internos: pasar por `localizePath(path, currentLanguage())` en `render.js` (bands, styles, concertPath), `calendar-render.js`, `site-footer.js`, `consent-banner.js`, `site-nav.js` (`CURRENT_HREF` y `markCurrentNav` comparan con la ruta sin prefijo), `brand` del index. Marca y navegación mantienen `data-link`.
5. `web/src/head.js`: `pathOf` incluye prefijo según idioma; `applyHead` pone canonical/og:url con prefijo, `og:locale`, y crea/actualiza `link[rel=alternate][hreflang]` (es, en, x-default) salvo en noindex/notfound.
6. `web/src/language-switcher.js`: al cambiar, `navigate(localizePath(pathSinPrefijo, lang) + search + hash)` además de `setLanguage`/`applyStaticTranslations`; `select.value` sincronizado con la URL en popstate. `main.js`: `currentPath` ya cubre el cambio de ruta; añadir el aviso de sugerencia en `/` (clave nueva en es.json y en.json, mismas claves).
7. `worker/seo.js`: `pageMeta({ ..., lang })` con plantillas EN (`TEMPLATES` por idioma; el test de sincronía con locales se extiende a en.json); `url` con prefijo; devolver `alternates: [{hreflang, href}]`. `renderHead` acepta `lang` (reescribe `<html lang>` y `og:locale`) y `alternates` (inyecta `<link rel="alternate" hreflang>` antes de `</head>`, una sola vez). `buildSitemap`: namespace `xmlns:xhtml`, una `<url>` por idioma con `xhtml:link` es/en/x-default (excluye favorites/metrics). Nuevo `homeNoscript({ concerts, lang, today })` escapado y `bandNoscript`/`concertNoscript` aceptan `lang` (textos «No hay conciertos próximos» / «No upcoming concerts»).
8. `worker/index.js`: en `handle`, detectar `/en` o `/en/...` con `stripLangPrefix`, resolver la ruta sobre el path sin prefijo y pasar `lang` a `withMeta`/`withHtml`; `/` y `/en` pasan por `withHtml` con metas de portada + `homeNoscript` (usa `repository.listConcerts({ from: today })`). `/en/api/*` y `/en/sitemap.xml` NO existen (404). Slug desconocido bajo `/en`: 404 + noindex como en ES. `ETag`/304 intactos (el idioma está en la URL, así que no hace falta `Vary: Accept-Language`).
9. `wrangler.jsonc`: añadir a `run_worker_first` `"/en"`, `"/en/*"` y actualizar el comentario de cabecera. Comprobar que `not_found_handling: "404-page"` sigue sirviendo 404 para `/en/ruta-inexistente` (ruta que el Worker no reconoce => `env.ASSETS`).
10. `web/index.html`: sustituir el texto del `<noscript>` por uno bilingüe corto (el Worker lo reemplaza con el listado); `lang-select` y marca intactos.
11. Docs: actualizar CLAUDE.md (SEO y rutas), comentario de `worker/index.js`, `docs/openapi.yaml` no cambia (la API no tiene prefijo). Anotar en `data/README.md` solo si aplica (no aplica).

## Tests
Python no cambia (`pytest` debe seguir en verde).
- `tests-js/router.test.js` (o el existente): `parseRoute` con `/en...`.
- `tests-js/seo.test.js`: `pageMeta` EN (title/description/url con `/en`), plantillas EN sincronizadas con `en.json`, `renderHead` con `lang` y `alternates` (no duplica al repetirse, escapa), `buildSitemap` con `xhtml:link` y sin favorites/metrics, `homeNoscript` escapa HTML y limita a 50, texto vacío bilingüe.
- `tests-js/worker-seo.test.js`: `GET /` y `GET /en` con repositorio inyectado: `<html lang>`, canonical, 3 `hreflang`, noscript con conciertos; `/en/bands/x` metas en inglés; `/en/bands/desconocido` => 404 + noindex; `/en/favorites` noindex sin hreflang; `/en/api/bands` => no es API; 304 con `If-None-Match`; la ruta ES sigue idéntica salvo el añadido de hreflang.
- `tests-js/head.test.js`: `applyHead` en EN pone canonical con `/en`, `link[hreflang]` sin duplicados al cambiar de ruta, sin hreflang en `/favorites`.
- `tests-js/language-switcher.test.js`: cambiar a EN navega a `/en/...` conservando search y hash y vuelve a ES quitando el prefijo; `popstate` actualiza el selector.
- `tests-js/i18n.test.js`: la URL manda sobre `localStorage`; sugerencia en `/` solo sin elección guardada y `navigator.language=en-*`, nunca en otras rutas.
- Pruebas de enlaces: con idioma EN, las `a[data-link]` de render, footer, consent y calendario llevan `/en`.
- Revisar y ajustar los tests actuales que fijan `html lang="es"` o el texto antiguo del `<noscript>`; sin ampliar su alcance.
- `e2e/` (no entra en `npm test`): ejecutar `npm run test:e2e` una vez; axe en `/en` (idioma de la página = `en`).

## Datos externos
No hacen falta. No interviene el `investigador`.

## Riesgos y dudas abiertas
- Textos duplicados entre `worker/seo.js` y los locales (ya existe el test de sincronía; hay que extenderlo o fallará en CI).
- Muchos `href` están codificados a mano en el front; omitir uno deja al usuario saltando de EN a ES. Mitigación: test que recorre los `a[data-link]` renderizados en EN y exige prefijo.
- Páginas `/conciertos/:slug` EN con JSON-LD en español (nombres de sala/ciudad son datos); aceptable en el MVP, `inLanguage` se puede añadir después.
- La sugerencia en `/` usa el toast; si choca con el aviso de analítica (BOLO-70) conviene mostrar solo uno a la vez. Confirmar con el revisor.
- Sin traducir slugs: `/en/conciertos/...` queda semi-traducido; aceptado para no duplicar rutas y el sitemap.
- Posible indexación inicial de dos versiones tardará en reflejarse; no hay migración de URLs, así que no hay riesgo de pérdida de posiciones.
- Fuera de alcance: prerenderizado completo (SSR) de la agenda, selección por cookie, más idiomas, `/en` para la API.
