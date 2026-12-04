# Investigación para el ADR de BOLO-87 (arquitectura de render)

Fecha de consulta de todas las fuentes: 2026-12-04. Los datos proceden de lecturas de las páginas citadas (resumidas por la herramienta de fetch). «No encontrado» = la fuente no lo dice.

## 1. Versión estable de Astro y requisitos de Node

- Última versión publicada: **astro@7.4.14** (publicada el «01 Dec»; la página no muestra el año, se asume 2026). Fuente: https://github.com/withastro/astro/releases
- Astro 7.0 publicado el 22-06-2026 (https://astro.build/blog/astro-7/). Astro 7.4 anunciado el 15-10-2026 (https://astro.build/blog/). Astro 6.0 publicado el 10-03-2026 (https://astro.build/blog/astro-6/).
- Node: la guía de instalación pide **Node.js v22.23.4 o superior** y dice que las versiones impares (p. ej. v23) no se soportan. Fuente: https://docs.astro.build/en/install-and-setup/
- Contradicción: la guía de Cloudflare dice «Astro 6.x and 7.x require Node.js 22.12.0 or later» (https://developers.cloudflare.com/workers/framework-guides/web-apps/astro/). El post de Astro 6 dice «Node 22 o superior; Node 18 y 20 ya no se soportan». DUDA: mínimo exacto (22.12.0 vs 22.23.4); fiarse de la doc de Astro (22.23.4) y verificar `engines` en el package.json de astro. El npm de `astro` devolvió 403, no se pudo comprobar.
- Guía de actualización a v7: no declara el mínimo de Node (https://docs.astro.build/en/guides/upgrade-to/v7/).
- Nota: el repo usa `.nvmrc`; no se ha comprobado su versión frente a este requisito.

## 2. Adaptador @astrojs/cloudflare

- Versión actual mostrada en la doc: **v14.4.10**. «Astro 6 requires an upgrade to v13 of this adapter.» No se indica qué versiones de Astro acepta la v14. Fuente: https://docs.astro.build/en/guides/integrations-guide/cloudflare/
- Dev en workerd: **sí**, con Astro 6 y adaptador v13+: `astro dev` y `astro preview` usan el plugin de Vite de Cloudflare para correr en el runtime real de Workers. Las páginas prerenderizadas también corren en workerd por defecto (`prerenderEnvironment: 'node'` como alternativa; añadido en v13.1.0). Mismas fuentes + https://astro.build/blog/astro-6/ («runs workerd during development, prerendering, and production»).
- Bindings D1: la doc del adaptador solo cita D1 como ejemplo de binding en `wrangler.jsonc` («KV, D1, Durable Objects, etc.»). El post de Astro 6 lista D1 entre los bindings disponibles en desarrollo local (junto con KV, R2 y Durable Objects), sin más detalle. **No hay guía específica Astro + D1 encontrada** en las páginas consultadas. Restricción: no se pueden usar bindings si el sitio es puramente estático (https://developers.cloudflare.com/workers/framework-guides/web-apps/astro/).
- Con Astro 6, `main` debe apuntar a `@astrojs/cloudflare/entrypoints/server`; se necesita el flag `nodejs_compat` para APIs de Node. Salida `output: 'server'`; páginas con `export const prerender = true` salen estáticas.
- Extra: v14.3.0 añade `finalize()` para entrypoints personalizados (https://astro.build/blog/ , Astro 7.3). Astro 7.0 menciona `cacheCloudflare()` experimental (`@astrojs/cloudflare/cache`) (https://astro.build/blog/astro-7/).

## 3. Live Content Collections y Server Islands

- Live Content Collections: **estable desde Astro 6**. Cita: «Live Content Collections are now stable in Astro 6.» https://astro.build/blog/astro-6/ . La doc de colecciones y la de referencia no usan la etiqueta «experimental»; la subsección «Caching live data» figura como añadida en astro@7.0.0 (https://docs.astro.build/en/guides/content-collections/ ; https://docs.astro.build/en/reference/experimental-flags/live-content-collections/).
- Server Islands: experimentales en 4.12 (https://astro.build/blog/astro-4120/); en Astro 5.0 (03-12-2024) el flag `experimental.serverIslands` se eliminó y la función está disponible sin flag (https://docs.astro.build/en/guides/upgrade-to/v5/). La doc no usa la palabra «stable», pero tampoco está en «Experimental features» (https://docs.astro.build/en/guides/server-islands/). Requiere adaptador (`server:defer`). Conclusión: estable de facto desde 5.0, redactarlo con esa cautela.

## 4. i18n con rutas en Astro

Fuente: https://docs.astro.build/en/guides/internationalization/
- Configuración `i18n` con `locales` y `defaultLocale` en `astro.config.mjs`; carpetas de `src/pages/` con el nombre exacto de cada locale. Helper `getRelativeLocaleUrl()` de `astro:i18n`.
- `prefixDefaultLocale` (desde 3.5.0), por defecto `false` (ES sin prefijo, `/en/...` con prefijo). `redirectToDefaultLocale` disponible.
- Routing `manual` (4.6.0); `domains` (4.9.0, exige `output: "server"`); `fallback` con `fallbackType` `redirect` o `rewrite` (4.15.0); rutas personalizadas por locale (`path` + `codes`).
- `Astro.preferredLocale`, `Astro.preferredLocaleList` y `Astro.currentLocale`.
- Relevancia: hoy el front usa i18next con ES por defecto sin prefijo en URL; el i18n nativo de Astro encaja con `prefixDefaultLocale: false`.

## 5. HonoX y tamaño de hono/jsx

- HonoX: **«alpha stage»**. Cita del README: «HonoX is currently in the "alpha stage". Breaking changes are introduced within the same major version, following semantic versioning for zerover.» https://github.com/honojs/honox
- Tamaño de `hono/jsx`: **no encontrado** en la doc oficial (https://hono.dev/docs/guides/jsx no da tamaños; https://hono.dev/docs/ tampoco).
- Cifras oficiales relacionadas: `hono/tiny` «under 14KB» minificado (https://hono.dev/docs/). Para `hono/jsx/dom` (cliente): «The counter program in hono/jsx/dom is only 2.8KB with Brotli compression, but 47.8KB for React.» (https://hono.dev/docs/guides/jsx-dom). El renderizado JSX en servidor no se envía al navegador.
- DUDA: la cifra de 2.8 KB puede estar desactualizada; el PR https://github.com/honojs/hono/pull/3295 indica que `jsx/dom` creció (16108 bytes sin comprimir frente a 11930 la variante tiny propuesta, no fusionada hasta donde se vio). Medir con un build real si importa.

## 6. Adquisición de Astro por Cloudflare

- Fecha: **16 de enero de 2026**. Nota de prensa oficial: https://www.cloudflare.com/press/press-releases/2026/cloudflare-acquires-astro-to-accelerate-the-future-of-high-performance-web-development/ . Dice que The Astro Technology Company se une a Cloudflare y que «Astro will remain open source».
- Licencia MIT y «agnóstico de plataforma»: la nota de Cloudflare no menciona MIT; lo afirman medios secundarios (p. ej. https://thenewstack.io/cloudflare-acquires-team-behind-open-source-framework-astro/ ), no verificado en fuente oficial. Los medios hablan de adquisición del equipo/empresa; Fred Schott (CEO de Astro Technology Company) lo comentó.
- Blog de Astro: en el índice consultado (https://astro.build/blog/) no se vio ningún post sobre la adquisición (solo se listan entradas de jun-nov 2026): no encontrado.
- Astro 6 (beta en curso en enero) incluye el dev server rediseñado sobre workerd (prensa, cobertura secundaria).

## 7. JS base que envía Astro por defecto

- La doc lo expresa como «Zero JS, by default: Less client-side JavaScript to slow your site down.» https://docs.astro.build/en/concepts/why-astro/
- La cifra literal «0 KB» **no aparece** en lo consultado; es la interpretación de «zero JS by default». Los componentes interactivos (islas con `client:*`) sí añaden JS. Server Islands (`server:defer`) añaden un pequeño script de carga: tamaño **no encontrado**.

## Dudas abiertas para el ADR

1. Mínimo exacto de Node (22.12.0 vs 22.23.4).
2. Ausencia de guía oficial Astro + D1 (solo mención como binding).
3. Tamaño actual de `hono/jsx` (servidor) no publicado; `hono/jsx/dom` 2.8 KB Brotli (cifra de v4.0.0, posiblemente desfasada).
4. Estabilidad de Server Islands inferida (flag eliminado en 5.0), no declarada con la palabra «stable».
5. Licencia MIT tras la adquisición no confirmada en fuente oficial.
6. Versión 7.4.14 sin año visible en la página de releases.
