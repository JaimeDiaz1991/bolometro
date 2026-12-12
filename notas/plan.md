# Plan BOLO-174: SSR 3 (/styles/:slug, /favorites, 404) con lang y hreflang

## Objetivo
Que `/styles/:slug`, `/favorites` y la 404 (ES y `/en`) salgan del Worker con HTML completo en su idioma, sin romper la SPA.

## Alcance
- Dentro: esas tres rutas. `/favorites` es solo un armazón (título y texto), sin datos de usuario y noindex.
- Fuera: `/entradas`, `/conciertos`, festivales y estáticas; islas; nuevas cadenas, CSS o JS de cliente.
- Hreflang: es/en/x-default solo en `/styles/:slug` conocido; ninguno en favoritos ni 404 (noindex). Ya lo hace `renderHead`.

## Pasos
1. `worker/ssr.js`, `injectSsr`: acepta `heading` (sustituye el texto de `data-i18n="heading"`, después de la
   traducción EN, escapado con `html`) y `marker: false` (no pone `data-ssr`). Sin marker en favoritos ni 404:
   esas vistas no pasan por `loadAndRender`, el atributo quedaría y la carga siguiente no pintaría esqueleto.
2. `worker/ssr.js`: `styleListing` = `list(..., linkBands=true)` o `noConcertsStyleOnly`; `styleExtras` =
   estilo padre, subestilos, grupos del estilo (`bandsWithStyle` de `web/src/filters.js`, comprobar que se puede
   importar en el Worker) y enlace `backHome`, con `localizePath`. Mismo orden que `paintExtras` de `app.js`.
3. `worker/index.js`, `withMeta` (estilo conocido): `repository.listConcerts({ style, from: today })` + `sanitizeConcert`,
   `meta.ssr` con marker, heading = nombre del estilo por idioma (igual que `head.js`), `meta.noscript = ""`.
4. `worker/index.js`: pasar `styles` por `cachedPage` (hoy solo `bands` y portada).
5. `/favorites`: `meta.ssr` sin marker: heading `favoritesHeading`, listing `<p class="empty">` con
   `favoritesDescription` y enlace a la agenda. Conservar el `<noscript>` bilingüe (dice que hace falta JS).
6. 404: función `notFoundMeta(lang)` (title `notFoundTitle`, noindex, sin alternates, url/canonical = portada del
   idioma como hace `head.js`; ssr sin marker: heading `notFoundHeading`, `notFoundText` + `backHome`; noscript "").
   Usarla en `withMeta` para slug desconocido o mal formado (también bandas, conciertos, festivales).
7. Rutas desconocidas: envolver las dos salidas a `env.ASSETS.fetch(request)` (rama `/en` no SPA y la no-SPA).
   Solo si GET/HEAD, `res.status === 404` y `content-type` text/html: `withHtml(..., notFoundMeta(lang), 404)`.
   Todo lo demás (assets, 200, 304, redirecciones) pasa intacto. HEAD: pedir el asset con GET para tener cuerpo.
8. Actualizar comentario de cabecera de `worker/index.js`, línea de CLAUDE.md y nota en ADR 0003.

## Tests que lo demuestran
- `tests-js/ssr.test.js` o `worker-seo.test.js`, cada caso en ES y EN:
  - estilo: 200, `<html lang>`, 3 hreflang, canonical, h1, filas (incluye subestilos), extras, datos hostiles escapados;
  - favoritos: 200, lang, noindex, sin hreflang, h1 y texto, sin `data-ssr` ni filas;
  - 404 (slug desconocido y ruta inventada, `/en/otra`): status 404, lang, noindex, sin hreflang, texto traducido,
    HEAD sin cuerpo; un asset 404 no HTML y un 200 pasan sin cambios;
  - caché de estilos: hit, clave por ruta/día/despliegue; un 404 no se guarda.
- Cliente: cargar el HTML SSR de estilo, `loadAndRender` lo sustituye; un fallo lo conserva con un solo aviso.
- Revisar tests que asumen lo anterior: `worker-seo.test.js` ("404 with home metas") y `worker-security.test.js`
  (el 404 HTML ahora se reescribe: cambia cache-control, se mantiene status 404).
- `e2e/ssr-no-js.spec.js`: añadir estilo, `/favorites`, ruta inventada y sus `/en`.
- `npm run check`, `python3 -m pytest -q`, `npm run test:e2e` (axe: un solo h1, sin ids duplicados).

## Datos de internet
No hacen falta.

## Riesgos y dudas
- CSP: nada inline; usar solo la plantilla `html`. `dist/404.html` debe conservar `#listing` y `#extras` vacíos.
- La SPA hace `extras.replaceChildren()` al empezar la ruta: en estilo los extras SSR desaparecen hasta cargar, y si
  falla la API no vuelven (igual que en la portada desde BOLO-173). No se corrige aquí.
- El SSR de estilo ignora la query (`?city=`...): parpadeo hasta que la SPA filtra, como en la portada.
- El meta noindex del servidor sigue tras navegar en cliente desde favoritos/404: comportamiento ya existente.
- Sin JS la nav y el selector de idioma siguen sin funcionar (fuera de alcance).
- Caché de estilos en el edge y TTFB: sin verificar en producción.
