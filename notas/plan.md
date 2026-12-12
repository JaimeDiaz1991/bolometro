# Plan BOLO-172: SSR 1, decisión de arquitectura con medición (parte de BOLO-88)

## Objetivo
Decidir por escrito cómo pinta HTML el Worker, cómo se cachea y cómo se hidratan las islas, con JS inicial y TTFB medidos en una portada de prueba, sin tocar lo desplegado.

## Hipótesis a validar (no dar por decidida antes de medir)
- HTML: plantillas de cadenas en el Worker con un helper `html` que escapa por defecto, sin dependencias nuevas.
- Caché: `caches.default` con clave idioma + `repository.dataVersion` + día de Madrid + id del despliegue (patrón de `cachedConcerts` en `worker/index.js`); `ETag` hacia el navegador.
- Islas: ES modules propios que mejoran el DOM ya pintado (sin repintar), cargados con `import()` solo si existe `[data-island]`; CSP sin nada inline.

## Pasos
1. `spikes/ssr/{worker.js,templates.js,wrangler.jsonc}`: Worker aparte (nombre `bolometro-ssr-spike`) que pinta `/` en SSR con `worker/repository.js`, con todos los próximos conciertos agrupados por mes. Verificable: `curl` muestra conciertos sin JS. Sin `innerHTML` en cliente.
2. Plantillas: escape de texto y atributos, y solo URLs https. Verificable con test.
3. Caché en el spike: MISS/HIT visible en una cabecera (`x-ssr-cache`), 304 con `If-None-Match`. No cachear errores.
4. Tres islas en `spikes/ssr/islands/`, reutilizando lógica pura existente:
   - favoritos (`web/src/favorites-store.js`, botón `aria-pressed`, persiste al recargar);
   - filtros (ciudad/estilo/q con `web/src/filters.js`; ocultan filas y actualizan la URL);
   - calendario (`web/src/date-range.js`, carga al abrirlo).
   No importar `i18n.js`/i18next: los textos llegan en el HTML (`data-*`). Si un módulo arrastra dependencias, anotarlo.
5. `spikes/ssr/vite.config.js` (Vite ya instalado) compila las islas a `spikes/ssr/dist/`, ignorado por git. No escribir en `dist/`.
6. `scripts/measure-ssr.mjs`, reproducible:
   - JS: gzip nivel 9 (reutilizar `measureAssets`/`initialAssets` de `scripts/bundle-size.mjs` o su criterio). Inicial = entrada + imports estáticos; perezosos aparte; portada actual = `npm run build`.
   - TTFB: `wrangler dev --local` para la portada actual y el spike (dos puertos), mismos datos y `Accept-Encoding`; descartar calentamiento, N >= 50, mediana y p95; spike en MISS (query o cabecera que salte la caché) y en HIT.
   - HTML: bytes gzip y número de conciertos presentes sin JS.
   - Salida: tabla Markdown por stdout; cierra los procesos al acabar.
7. `docs/adr/0003-ssr-worker-islas.md`: contexto, opción elegida, descartadas, tabla de cifras (fecha, comando, Node, máquina), etiquetas medido/observado/estimado, límites, plan de migración por rutas para los siguientes tickets de BOLO-88 (reversible con `run_worker_first`) y criterio de salida.
   - Descartadas a tratar: SPA actual; Astro; Hono JSX; reutilizar `render.js` con un DOM en el Worker; SSG/prerender en build. Lo no prototipado se declara «no medido».
8. `docs/adr/0001-arquitectura-render.md`: solo una línea «sustituido en parte por ADR 0003». Su baseline de 36 kB está obsoleto (hoy unos 70 kB): no copiarlo, volver a medir. Añadir en `CLAUDE.md` una línea que apunte al ADR 0003 y al spike.

## Tests que lo demuestran
- `tests-js/ssr-spike.test.js`: HTML con conciertos sin JS; datos con `<script>` y comillas salen escapados; MISS y luego HIT (caché inyectada); 304; las islas en happy-dom marcan favorito, filtran y cargan el calendario.
- `node scripts/measure-ssr.mjs` termina con 0 y sus cifras coinciden con las del ADR (TTFB con margen).
- En verde sin cambiar presupuestos: `npm run check`, `npm run size`, `python3 -m pytest -q`, `npm run test:e2e` (decir si no se pudo ejecutar).
- `git diff main` sin cambios en `worker/`, `web/`, `wrangler.jsonc` ni `vite.config.js`.

## Datos de internet
Ninguno. No se necesita `investigador`.

## Riesgos y dudas
- TTFB local no es TTFB en el edge (sin red ni arranque en frío real); la Cache API no guarda en `*.workers.dev` (según CLAUDE.md, sin verificar en real). El ADR debe decir que en el sitio actual el HIT puede no existir hasta tener dominio propio, o usar otra caché.
- El spike no tiene paridad: su JS es un suelo. El ADR debe listar lo que falta (i18n, hoja de filtros, venta/reloj, consentimiento, analítica) y estimar el JS con paridad por separado, sin mezclarlo con lo medido.
- Plantillas en servidor y `render.js` en cliente serían dos caminos de render durante la migración: decidir en el ADR cómo se evita que diverjan.
- «Hoy» y los estados de venta dependen del reloj: la caché caduca a medianoche y el cliente sigue ajustando las horas clave.
- Sin dependencias nuevas, Astro y Hono quedan comparados sin medida; si se exige medirlos, lo aprueba una persona.
