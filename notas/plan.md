# Plan BOLO-87: Spike + ADR de arquitectura de render

## Objetivo
Dejar en `docs/adr/0001-arquitectura-render.md` una decisión razonada entre (1) Astro 6 + adaptador Cloudflare, (2) Hono JSX SSR + islas propias y (3) mantener la SPA sin framework con prerender por scripts. La decisión se apoya en medidas locales reales del build actual y en estimaciones marcadas como tales. No se toca código de `src/`, `web/` ni `worker/`.

## Realidad del código (equivalentes de los nombres del ticket)
- `web/src/vista.js`, `render.js` y `mensajes.js` se corresponden con `web/src/view.js`, `render.js` e `i18n.js` más `locales/{es,en}.json`.
- La SPA arranca en `main.js`, enruta con `router.js` (History API) y compone con `app.js`.
- Cada ruta carga `/api/*` desde el cliente.
- El Worker inyecta metas SEO por ruta en `worker/seo.js` y sirve `index.html` en `/bands/*`, `/styles/*`, `/favorites` y `/metrics` (`run_worker_first`).
- El i18n actual es i18next en cliente, con selector de idioma y sin rutas por idioma.
- Dependencias: solo `i18next` en runtime; Vite 8, vitest y wrangler 4 como devDependencies.
- `worker/repository.js` ya aísla el acceso a datos (async), y `docs/spike-d1.md` y `tests-js/d1-schema.test.js` cubren BOLO-37.

## Pasos
1. Medir el baseline real. Con `npm ci && npm run build`, anotar en el ADR:
   - bytes en bruto y gzip de cada `.js`/`.css` de `dist/assets/`, y el total de JS inicial de `/` y de `/bands/:slug`, que es el mismo bundle (script: `find dist -name '*.js' | xargs wc -c`, y `gzip -c | wc -c`);
   - número de peticiones de arranque (HTML, JS, CSS, `/api/...`);
   - tamaño de `worker/` bundle (`npm run check:worker`, salida en `.wrangler/dry-run`);
   - tamaño de `i18next` dentro del bundle.
   Verificable: la tabla de cifras en el ADR coincide con la salida de los comandos.
2. Medir lo medible del flujo actual sin red externa:
   - `npm run dev` (`wrangler dev` local) y comprobar que el HTML de `/bands/:slug` solo trae el contenedor vacío y metas. Es evidencia de que el LCP depende de JS y de la llamada a la API.
   - Si hay Chrome o Lighthouse instalado localmente, correrlo contra `wrangler dev` y anotar LCP, INP/TBT y CLS como medida de laboratorio.
   - Si no están, marcarlo como pendiente. No instalarlos.
3. Comprobar la disponibilidad de red. Con `npm view astro version` y `npm view hono version` (solo lectura, sin tocar `package.json`):
   - si responde, anotar versión y fecha para el criterio de madurez;
   - si no, escribir «no verificado» y apoyarse en el conocimiento previo, indicándolo.
4. Prototipos. Criterio de viabilidad: solo si se pueden crear fuera del proyecto principal (p. ej. un directorio temporal bajo `/tmp`, sin modificar `package.json` ni `package-lock.json` del repo) y hay red.
   - Si hay red: scaffold mínimo de Astro (portada y ficha con datos de `data/*.json`) y de Hono JSX en `/tmp`, medir JS enviado y HTML inicial con `wrangler dev`, y registrar solo los resultados en el ADR. No se commitea el prototipo.
   - Si no hay red, o la versión de Node o `wrangler` no encaja: documentar «prototipos pendientes» con los pasos exactos y el criterio de aceptación. Es el caso más probable en autónomo.
   - El despliegue en preview queda siempre como pendiente (restricción del modo autónomo).
5. Prototipo sin dependencias nuevas de la opción 3, que sí es viable. Estimar o medir con un script desechable en `/tmp`, o por inspección de `worker/seo.js`:
   - cómo se prerenderizaría `/bands/:slug` reutilizando `repository.js` y `view.js` en Node con happy-dom (ya es devDependency);
   - el coste de hidratar o repintar sobre el HTML prerenderizado.
   Documentar la conclusión, sin dejar código en `src/` ni `web/`.
6. Redactar el ADR (`docs/adr/0001-arquitectura-render.md`) con las secciones:
   - Contexto y estado (Propuesto; la decisión final es del equipo).
   - Opciones.
   - Tabla de criterios por opción, con cada celda marcada «medido» o «estimado»: JS inicial, LCP/INP, paridad dev/prod en Workers, coste de migrar `view.js`/`render.js`/`i18n.js`, i18n ES/EN con rutas (`/es/...`, `/en/...`, hreflang, sitemap en `seo.js`), encaje con D1/BOLO-37 vía `repository.js`, curva de aprendizaje y madurez.
   - Decisión recomendada.
   - Consecuencias.
   - Qué queda pendiente de medir.
7. Plan de migración por rutas dentro del ADR, empezando por `/bands/:slug`:
   - Fases: ficha de grupo, estilos, portada, `/favorites` y `/metrics`.
   - `/favorites` y `/metrics` se quedan como islas cliente por usar localStorage y consentimiento.
   - Para cada fase: criterio de salida, tests que deben seguir en verde (`tests-js/`, incluidos los de a11y y favoritos) y estrategia de reversión mediante `run_worker_first` por ruta.
   - Qué hacer con `worker/seo.js`, la caché `ETag` y la API en cada opción.
8. Referenciar el ADR desde `CLAUDE.md` (una línea en Estructura) y dejar el resultado en `notas/resultado.md`.

## Tests y verificaciones
- No se añade lógica nueva, así que no hay tests nuevos.
- La regresión se comprueba con `python3 -m pytest -q` y `npm test`, que deben seguir en verde. Si se añade un test, que sea uno ligero (p. ej. que el ADR exista y tenga las secciones requeridas).
- `npm run build` debe seguir funcionando y es la fuente de las cifras del paso 1.

## Datos de internet (investigador)
- Opcional. Si hay red, el investigador deja en `data/` o mejor en `notas/investigacion.md` (markdown, no JSON del dominio):
  - versión estable y fecha de lanzamiento de Astro, `@astrojs/cloudflare` y Hono;
  - requisitos de Node y de Workers (compatibility_date, assets);
  - soporte de i18n por rutas en Astro;
  - cada dato con URL https oficial y fecha de comprobación.
- No toca los JSON del dominio (los valida `src/`).

## Riesgos y dudas
- Sin red no se pueden instalar Astro ni Hono, así que LCP/INP de la opción 1 y 2 serán estimaciones. Hay que etiquetarlas claramente, sin inventar cifras.
- Los nombres del ticket (`vista.js`, `mensajes.js`) no existen; se usan los equivalentes reales y se aclara en el ADR.
- Los tests de a11y y favoritos dependen de happy-dom y del DOM actual. Una opción SSR obligaría a replantearlos.
- Cambiar a rutas por idioma afecta al sitemap, a la canonical y al `hreflang` de `worker/seo.js`.
- El encaje con D1 es parecido en las tres opciones, porque `repository.js` ya abstrae los datos. La diferencia está en dónde corre: el render en el Worker permite leer D1 directamente.
- La decisión final (ADR «Propuesto») y los prototipos desplegados en preview requieren intervención humana.
