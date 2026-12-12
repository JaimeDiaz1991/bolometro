# ADR 0001: Arquitectura de render (BOLO-87)

- Estado: **Propuesto**. La recomendación es una **propuesta condicionada, candidata a validar con prototipos**; no es una decisión cerrada. Debe validarla una persona.
- Sustituido en parte por el [ADR 0003](0003-ssr-worker-islas.md) (BOLO-172).
- Fecha: 2026-12-04
- Fuentes externas: `notas/investigacion-adr.md` (consultadas el 2026-12-04).

Convención de etiquetas en las tablas:

- **medido**: número obtenido en este repo (solo el baseline de `dist/` con `npm run build` y el recuento de líneas).
- **observado**: leído en el código del repo o en la documentación oficial, sin ejecutar prototipos.
- **estimado**: juicio del autor sin medida ni fuente directa.

Nota de nombres: el ticket menciona `vista.js`, `render.js` y `mensajes.js`. En el repo equivalen a `web/src/view.js`, `web/src/render.js` e `web/src/i18n.js` junto con `web/src/locales/{es,en}.json`.

Nota de versión: el ticket habla de Astro 6. Hoy la versión mayor vigente es Astro 7 (7.0 el 22-06-2026; última 7.4.14, publicada el 1 de diciembre, año no visible en la página). Se propone partir de la versión mayor vigente y verificar sus requisitos (Node y adaptador) en el prototipo. Astro 6 (10-03-2026) queda como alternativa si 7 diera problemas.

## Contexto

Hoy Bolómetro es una SPA sin framework (Vite 8, ES modules, `i18next`) servida por un Worker de Cloudflare:

- `GET /bands/:slug` devuelve `index.html` con un contenedor vacío más metas inyectadas por `worker/seo.js` (title, description, canonical, og:*, twitter:*). Es verificable leyendo `worker/seo.js`. El contenido real (conciertos, nombre del grupo) solo aparece tras ejecutar JS y llamar a `/api/*`, así que el LCP depende del JS y de una petición de red (observado en el código; LCP no medido).
- El i18n es de cliente (i18next, ES por defecto, selector de idioma) y no hay rutas por idioma (ni `hreflang`).
- El acceso a datos está aislado en `worker/repository.js` (async), alimentado por `worker/data-index.generated.js`, que se genera en build (`npm run build:data`). Por eso hoy **cada cambio de datos ya es un despliegue**. BOLO-37 prevé D1 detrás de esa interfaz (futuro).
- Los tests de a11y y favoritos (`tests-js/`) usan happy-dom sobre el DOM actual.
- La ficha de grupo no es solo lectura: necesita favoritos, selector de idioma, consentimiento de analítica, toast y navegación (`site-nav.js`), es decir, varias islas cliente y i18n en cliente.

Se quiere decidir cómo renderizar para mejorar el HTML inicial (SEO, LCP) con un coste de migración razonable.

### Medidas del baseline (medido con `npm run build`)

| Concepto | Valor |
| --- | --- |
| `index.html` | 3,89 kB (1,37 kB gzip) |
| JS | 112,06 kB (36,07 kB gzip), un solo chunk, igual para `/` y `/bands/:slug` |
| CSS | 13,75 kB (3,31 kB gzip) |
| Worker total | 54,93 KiB (gzip 12,81 KiB) |
| `web/src` | 2383 líneas de JS en 29 módulos (`view.js` 100, `render.js` 409, `i18n.js` 78) |
| Catálogo | 14 grupos en `data/bands` |

## Opciones

1. **Astro (7.x vigente; 6.x como alternativa) + `@astrojs/cloudflare`.** Páginas `.astro` con prerender o SSR en Workers, islas cliente solo donde hace falta, enrutado i18n nativo.
2. **Hono JSX SSR + islas propias.** El Worker ya es código propio; se renderizaría JSX en servidor y se hidratarían islas escritas a mano. HonoX está en «alpha» (rompe compatibilidad dentro de la misma versión mayor), así que habría que construir las islas nosotros.
3. **Mantener la SPA con prerender por scripts.** Un script de build (Node + happy-dom, ya devDependency) reutilizaría `repository.js` y `view.js` para generar HTML por ruta, y el cliente repintaría encima. Sin dependencias nuevas.

## Tabla de criterios

| Criterio | 1. Astro | 2. Hono JSX + islas | 3. SPA + prerender |
| --- | --- | --- | --- |
| JS inicial en ficha | estimado: el ahorro real es **desconocido**. La doc dice «zero JS by default» (cifra «0 KB» literal no verificada), pero la ficha necesita islas (favoritos, idioma, consentimiento, toast, nav) e i18n en cliente, que reintroducen JS | estimado: bajo en servidor; las islas propias dependen de lo que escribamos; `hono/jsx/dom` publicado 2,8 KB Brotli, cifra posiblemente desfasada | medido: 36,07 kB gzip (bundle actual); no se reduce (el cliente sigue cargando todo) |
| HTML inicial con contenido | observado (doc): completo | observado (doc): completo | estimado: completo si se prerenderiza; hay que regenerarlo en cada build de datos (ya lo es hoy, ver abajo) |
| LCP / INP | pendiente (no medido; ver «Pendiente») | pendiente | pendiente |
| Paridad dev/prod en Workers | observado (doc oficial): `astro dev` y `preview` corren en workerd con adaptador v13+; no probado aquí | estimado: alta, es el mismo Worker | observado: ya existe con `wrangler dev` |
| Coste de migrar `view.js`/`render.js`/`i18n.js` | estimado: alto (reescritura a `.astro`, islas para la parte interactiva y migrar textos/i18n) | estimado: medio-alto (JSX en lugar de DOM; islas a mano) | estimado: bajo-medio (reutiliza `view.js`; riesgo en dos caminos de render); probablemente la opción más barata |
| i18n ES/EN con rutas (`/en/...`, hreflang, sitemap) | observado (doc): Astro i18n **solo enruta** (carpetas por locale, `prefixDefaultLocale: false`, helpers); los textos de `web/src/locales/{es,en}.json` y la lógica de i18next hay que migrarlos o mantenerlos | estimado: enrutado y textos manuales | estimado: enrutado y páginas por idioma manuales; textos reutilizables |
| Encaje con D1 / BOLO-37 vía `repository.js` | observado (doc): D1 como binding en el Worker; **no hay guía oficial Astro + D1** | estimado: directo | estimado: el prerender en build no lee D1 en caliente |
| Curva de aprendizaje | estimado: media (framework nuevo) | estimado: media (islas propias) | estimado: baja |
| Madurez | observado (doc): Live Content Collections estables desde Astro 6; Server Islands sin flag desde 5.0 (sin etiqueta «stable» explícita). Estabilidad real en este proyecto: no probada | observado: HonoX en alpha (README); Hono en sí, sin fuente consultada | observado: es el estado actual |
| Dependencias nuevas | astro + adaptador | hono (+ islas propias) | ninguna |

Solo las cifras del baseline son «medido». Las cifras de LCP/INP no se han medido para ninguna opción, y no hay ninguna medida de JS de un prototipo.

## Propuesta (condicionada a prototipos)

Se propone como **candidata la opción 1 (Astro, versión mayor vigente: hoy 7.x)**, migrando por rutas y manteniendo la API en el Worker actual. Es una propuesta condicionada: solo se adopta si los prototipos cumplen el criterio de aceptación; en caso contrario se adopta la opción 3.

A favor de la opción 1:

- El problema principal (HTML vacío en `/bands/:slug`) lo resuelve un renderizado en servidor/prerender; las tres opciones lo resuelven, con distinto coste.
- Astro aporta enrutado i18n por rutas (`/en/...`, hreflang) de forma nativa, aunque no resuelve los textos (ver tabla).
- Paridad dev/prod según la doc (no probada).
- Cloudflare adquirió Astro el 16-01-2026 y su nota afirma que seguirá siendo open source. La licencia MIT no está confirmada en fuente oficial (solo medios secundarios).

En contra / incertidumbres:

- El ahorro real de JS es desconocido: la ficha necesita islas y i18n en cliente, así que puede acabar cerca del baseline.
- La opción 3 es probablemente la más barata y no añade dependencias ni un segundo sistema de build; su límite es que no reduce JS y mantiene dos caminos de render.
- La opción 2 exige construir las islas (HonoX en alpha).
- Ninguna cifra de LCP/INP está medida, así que la ventaja de Astro en rendimiento es una hipótesis.

Sobre el argumento del «HTML prerenderizado desactualizado» (contra la opción 3): **no aplica hoy**. Los datos se empaquetan en build con `data-index.generated.js`, de modo que cada cambio de datos ya es un despliegue y el prerender se regenera en ese mismo build. Solo pesaría si los datos pasan a D1 (BOLO-37, futuro) y cambian sin desplegar.

### Dudas abiertas (de la investigación)

1. Mínimo exacto de Node para Astro: su doc pide 22.23.4 o superior; la guía de Cloudflare dice 22.12.0. Verificar `engines` del paquete `astro` (el npm devolvió 403). Estado del repo: `.nvmrc` = 24 (versión par; el CI usa `node-version-file: .nvmrc`) y `engines` de `package.json` = `>=22.12.0`. Solo habría que subir `engines` si se confirma el mínimo 22.23.4; no se ha comprobado que Astro 7 acepte Node 24 (se espera que sí por ser par y superior, pero es una suposición).
2. No hay guía oficial Astro + D1; probar el binding en el prototipo. Los bindings no funcionan en un sitio puramente estático.
3. Tamaño de `hono/jsx` en servidor no publicado; la cifra de `hono/jsx/dom` (2,8 KB Brotli) puede estar desfasada. Medir con un build real si se elige la opción 2.
4. Estabilidad de Server Islands inferida (flag eliminado en 5.0), no declarada con la palabra «stable».
5. Licencia MIT tras la adquisición sin confirmar en fuente oficial.
6. Versión 7.4.14 sin año visible en la página de releases.
7. Qué versiones de Astro acepta `@astrojs/cloudflare` v14 (doc: Astro 6 requiere v13; no se indica el rango de v14).
8. Si `finalize()` del adaptador (v14.3.0, según `notas/investigacion-adr.md`) permite de verdad componer un entrypoint propio con la API; no probado.

## Consecuencias

Positivas (estimadas, a confirmar): HTML con contenido para buscadores y LCP menos dependiente de JS; i18n por rutas y `hreflang`; posible reducción de JS en la ficha (magnitud desconocida).

Negativas y riesgos:

- Nueva dependencia (framework y adaptador), un segundo sistema de build y un framework que seguir.
- Hay que reescribir `view.js`/`render.js` para las rutas migradas y convivir con dos sistemas de render durante la migración.
- Los tests de `tests-js/` (a11y con axe-core, favoritos, e2e) dependen de happy-dom y del DOM actual; las rutas que pasen a Astro necesitarán tests equivalentes sobre el HTML renderizado.
- `worker/seo.js` deja de ser necesario en las rutas migradas (Astro emite title/metas/canonical), pero sigue generando `sitemap.xml` y `robots.txt` desde `repository.js` hasta decidir otra cosa.
- La caché `ETag` y la API `/api/*` no cambian de comportamiento, pero su entrypoint hay que reubicarlo (ver «Entrypoints»).
- Navegación híbrida durante la migración (ver más abajo).

## Plan de migración por rutas

Principio: una ruta cada vez, reversible mediante `run_worker_first` en `wrangler.jsonc`. Mientras una ruta no esté migrada, el Worker sigue sirviendo el `index.html` de la SPA.

### Entrypoints y coexistencia

El adaptador exige `main = @astrojs/cloudflare/entrypoints/server` (según la doc consultada). Hoy `main` es `worker/index.js`, que contiene la API (`/api/*`), el ETag, el Durable Object `MetricsDO`, el SEO y la delegación en `env.ASSETS`. Hay dos vías, a decidir en el prototipo:

- A. Entrypoint propio que envuelve al de Astro usando `finalize()` del adaptador (v14.3.0, según `notas/investigacion-adr.md`): el Worker actual atiende `/api/*`, sitemap y robots, y delega el resto en Astro. Es la preferida **si** `finalize()` funciona así; es una duda (nº 8), no verificada.
- B. Dejar `main` en el entrypoint de Astro y mover la API a rutas de endpoint de Astro (`src/pages/api/*`), con `MetricsDO` exportado desde el entrypoint. Mayor reescritura y riesgo para ETag/caché.

En ambos casos, `MetricsDO` y su migración (`migrations`, tag `v1`) deben seguir exportados por el Worker final, o se perderían los contadores.

### Build y CI

- Astro usa su propio Vite interno; hoy el front usa Vite 8 con `root: web` y `npm run build` genera `dist/`. Habría dos builds (o uno solo cuando todo esté migrado) y hay que evitar que compitan por `dist/`.
- `npm run build:data` (genera `data-index.generated.js`) debe seguir ejecutándose antes del build de Astro y de los tests; los scripts `pretest`/`prebuild` hay que conservarlos.
- `wrangler.jsonc`: `assets.directory` cambiaría a la salida del build de Astro (o a una mezcla), y `main` según la vía elegida arriba; revisar `run_worker_first`.
- CI (`.github/workflows/ci.yml`): `npm ci` → `npm run build` → `wrangler deploy` se mantiene, con `npm run check:worker` ajustado. Node viene de `.nvmrc` (24).

### Navegación híbrida durante la migración

Mientras convivan la SPA y las páginas Astro, un enlace de la SPA a una página Astro (y al revés) es una **carga completa**, no una transición del router. Consecuencias:

- Se pierde el estado de la agenda: filtro de día del calendario (no está en la URL), y el estado transitorio de toasts. `?fav=1` sí está en la URL, pero hay que respetarlo en la portada al volver.
- Duplicación temporal de `site-nav`, footer y `head` (título, metas, canonical) en las páginas Astro y en la SPA; hay que mantenerlos sincronizados (p. ej. `aria-current` de `markCurrentNav`) hasta cerrar.
- Los listeners globales del front (consentimiento, analítica) se arrancan de nuevo en cada carga completa.

### Fases y esfuerzo (todo estimado, en rangos; sin medir)

Fase 0 (prototipo, ver «Pendiente»): Astro en un directorio separado, sin tocar la SPA. Estimado: 1-3 días.

Fase 1: `/bands/:slug`. Estimado: 4-8 días (incluye resolver entrypoints y CI, que es lo más incierto).
- Astro renderiza la ficha leyendo datos desde `repository.js` o su equivalente. La interactividad mínima (botón de favoritos, selector de idioma, consentimiento, toast) como islas cliente.
- Reversión: quitar `/bands/*` de las rutas servidas por Astro y volver a `index.html` + `worker/seo.js`.
- `worker/seo.js`: se conserva la inyección para las rutas aún no migradas; se elimina para `/bands/:slug` al cerrar la fase.
- **Decisión a tomar en esta fase**: slug desconocido. Hoy es 200 + `noindex` (el front pinta el 404). Opciones: mantenerlo o pasar a 404 real (con `noindex`). Se decide al ver cómo lo resuelve Astro; no se fija en este ADR.
- i18n: enrutado `/en/bands/:slug` con ES sin prefijo (`prefixDefaultLocale: false`), `hreflang` y canonical por idioma; actualizar `sitemap.xml` en `seo.js`. Los textos de `locales/{es,en}.json` hay que migrarlos (o seguir usando i18next en las islas).
- Tests que deben seguir en verde: `python3 -m pytest -q`, `npm test` completo (incluidos `favorites-{e2e,edge,a11y}.test.js`, los de worker y SEO) y `npm run build`. Se añaden tests del HTML renderizado.
- Criterio de salida: HTML de la ficha con contenido sin JS, metas equivalentes a las actuales, TBT/LCP de la ficha no peores que el baseline.

Fase 2: `/styles/:slug`, mismo procedimiento. Estimado: 2-4 días.

Fase 3: portada `/` (agenda con filtros y calendario). Es la parte más interactiva: el listado y los filtros pueden quedar como isla cliente (`?fav=1`, filtros, selección de día) con el primer listado prerenderizado. Estimado: 5-10 días. Criterio: filtros y calendario con el mismo comportamiento (tests existentes en verde).

Fase 4: `/favorites` y `/metrics` **permanecen como SPA** (no se convierten en islas Astro): dependen de localStorage, consentimiento y `noindex`, y no se benefician del prerender. Se mantienen servidas por el Worker con el `index.html` de la SPA. Solo habría que mantener `site-nav` coherente. Estimado: 1-2 días. Esto implica que la SPA y su bundle no desaparecen del todo.

Cierre: decidir si se retira i18next o se mantiene en las islas y la SPA restante, y si `seo.js` queda reducido a sitemap y robots. Estimado: 1-3 días.

Total estimado: 14-30 días de trabajo, con mucha incertidumbre (no hay prototipo).

## Pendiente

### Imposible en modo autónomo (requiere una persona)

1. Prototipos de portada y ficha desplegados en **preview** (hace falta desplegar).
2. `npm create astro@latest` y la instalación de dependencias en el proyecto, necesarios para el prototipo de Astro y, si se compara, el de Hono JSX.
3. Medidas de **campo** de INP (datos reales o pruebas manuales con interacción).

### Omitido pero factible (se podría hacer sin desplegar)

4. Lighthouse **local** del baseline (`npm run build` + `wrangler dev` o servidor local) para obtener LCP, TBT y CLS de laboratorio de `/` y `/bands/:slug`.
5. Prototipo de **prerender de la opción 3** con happy-dom (script de build sin dependencias nuevas), para medir HTML sin JS y tiempo de build.

### Pasos propuestos (a hacer por una persona)

1. En un directorio o rama aparte, `npm create astro@latest` (versión mayor vigente) con `@astrojs/cloudflare`; comprobar Node (`engines` de `astro`) y la versión del adaptador compatible.
2. Implementar la ficha `/bands/:slug` y la portada leyendo `data/bands/*.json` (y probar un binding D1 de prueba y la vía de entrypoint A/B).
3. `npx wrangler versions upload` o un Worker de preview con otro nombre; no tocar producción.
4. Medir con Lighthouse (móvil, throttling por defecto, 5 ejecuciones, mediana) la ficha y la portada del baseline y de los prototipos; registrar JS transferido, LCP, TBT y CLS.
5. Anotar resultados en este ADR y pasar el estado a «Aceptado» o «Rechazado».

### Criterio de aceptación

Para las opciones 1 y 2, en la ficha:

- entregar el contenido en el HTML inicial;
- enviar menos JS que el baseline (36,07 kB gzip), medido en el prototipo real con sus islas;
- mejorar o igualar el LCP de laboratorio del baseline;
- TBT de laboratorio no peor que el baseline. **Lighthouse de laboratorio no mide INP**: se usa TBT como proxy y el INP (objetivo «bueno» ≤ 200 ms) se comprueba con datos de campo o una prueba manual de interacción;
- poder ejecutarse en `wrangler dev` y en preview sin cambios de código entre ambos.

La **opción 3** no reduce JS, así que no se evalúa por ese criterio: se evalúa por HTML con contenido sin JS (verificable con `curl`), metas/SEO equivalentes y LCP/TBT no peores que el baseline.

Si ni la opción 1 ni la 2 cumplen su criterio, o la ganancia sobre el baseline no compensa el coste estimado de migración, se adopta la opción 3.
