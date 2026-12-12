# ADR 0003: SSR en el Worker con islas (BOLO-172, parte de BOLO-88)

- Estado: **Propuesto**. Debe validarlo una persona. Sustituye en parte al ADR 0001.
- Fecha: 2026-12-12. Prototipo: `spikes/ssr/` (no se despliega; `worker/` y `web/` no cambian).

## Contexto
La portada es una SPA: el HTML es un armazón (con `<noscript>` de hasta 50 conciertos, sin enlaces de entradas), y la agenda usable necesita el JS inicial y `/api/concerts`. El objetivo de JS < 30 KB no se cumple (ver `docs/informe-rendimiento.md`).

## Decisión propuesta
- **HTML**: plantillas de cadenas en el Worker con un helper `html` que escapa por defecto (atributos siempre entre comillas, enlaces externos solo `https:`). Sin dependencias nuevas.
- **Caché**: `caches.default` con clave idioma + `repository.dataVersion` + día de Madrid + id del despliegue; `ETag`/304 hacia el navegador y las mismas `Cache-Control` que `/api/concerts`. Los errores no se guardan.
- **Islas**: ES modules propios que mejoran el DOM ya pintado (no repintan la lista), cargados con `import()` solo si existe su `[data-island]`; el calendario, al abrirlo. Sin i18next: los textos llegan en el HTML. Nada inline (compatible con la CSP).

## Cifras
Reproducir: `npm ci && node scripts/measure-ssr.mjs` (opcional: N, mínimo 50). Ejecución del 2026-12-12T08:35:32Z, Node v24.23.0, darwin arm64 (Apple M5), N=100 tras 10 de calentamiento, `wrangler dev --local`, mismos datos.

| Medida (etiqueta: medido) | Actual (SPA) | Spike SSR |
|---|---|---|
| JS inicial estático (gzip, B) | 75083 | 1178 |
| JS descargado en la primera visita (gzip, B) | >= 75083 | 4963 |
| JS bajo demanda (gzip, B) | hasta 15393 (todos los chunks perezosos) | 515 (calendario) |
| HTML de `/` (gzip -9, B) | 3046 | 4403 |
| JSON de `/api/concerts` (gzip -9, B) | 4901 | no se pide |
| Conciertos en el HTML sin JS | 44 (en `<noscript>`) | 44 |
| TTFB `/` sin caché (mediana / p95, ms) | 1.7 / 2.0 | 2.0 / 2.5 |
| TTFB `/` con HIT (mediana / p95, ms) | no aplica (no usa `caches.default`) | 1.6 / 2.0 |
| TTFB `/api/concerts`, con caché (mediana / p95, ms) | 1.5 / 2.0 | no se pide |

**Observado**: los TTFB locales difieren en décimas de milisegundo y varían entre ejecuciones; no demuestran mejora ni empeoramiento de TTFB. La ganancia medida es de JS y de no necesitar una segunda petición para ver la agenda.

## Límites
- TTFB local no es TTFB en el edge: sin red ni arranque en frío real. «Sin caché» usa `?nocache=1` (solo en el spike), que no incluye `cache.match`/`put`.
- Según `CLAUDE.md`, la Cache API no guarda en `*.workers.dev` (sin verificar en real): hasta tener dominio propio el HIT puede no existir en producción, y habría que contar con el coste sin caché u otra caché.
- **El spike no tiene paridad**: su JS es un suelo. Faltan i18n en cliente, cabecera y navegación, hoja de filtros, rango de fechas completo, «cerca de mí» y mapa, venta y su reloj, menú de acciones, consentimiento, analítica, vitals, buscador con sugerencias, metas/SEO/JSON-LD, cabeceras de seguridad completas y todo el CSS (tampoco se mide CSS; su HTML no lleva estilos ni la marca de las filas reales y crecerá).
- El spike tiene favoritos (botón por fila), filtros de ciudad, estilo y texto, y un calendario mínimo (un día cada vez).
- `date-range.js` llega con la isla de filtros (la importa `filters.js`): abrir el calendario solo descarga su propio módulo.
- Sin JS, el formulario de filtros y los botones de favorito quedan ocultos; el desplegable «Calendario» sí se ve y al abrirlo está vacío (a corregir antes de migrar).
- La isla de filtros del spike no sabe de `?fav=1` ni `?near=`: con ellos en la URL oculta todas las filas (sus conciertos no llevan slug de grupo ni coordenadas). Hay que resolverlo antes de llevarla a `worker/`.
- El `<noscript>` actual corta en 50 conciertos y el spike los pinta todos: la comparación de HTML vale con los 44 medidos, no con más de 50.
- Sin verificar en navegador real; las islas se prueban en happy-dom (`tests-js/ssr-spike.test.js`).
- **Estimado, no medido**: con paridad, el JS de la portada quedaría entre 20 y 35 KB gzip. Es un juicio sin prototipo: no usar como presupuesto; volver a medir por ruta.

## Opciones descartadas
| Opción | Motivo | Medida |
|---|---|---|
| Seguir con la SPA actual | JS inicial de 75 KB y agenda dependiente de una segunda petición | medida (columna «Actual») |
| Astro | Dependencia y cadena de build nuevas; habría que rehacer rutas y Worker | no medido |
| Hono JSX | Dependencia nueva; aporta escape y componentes que hoy cubre un helper pequeño | no medido |
| `render.js` en el Worker con un DOM simulado | Un solo render, pero exige una dependencia de DOM en el Worker y coste de CPU por petición | no medido |
| SSG/prerender en build | «Hoy» y el estado de venta dependen del reloj; exigiría reconstruir a diario | no medido |

Si se quiere medir Astro o Hono, una persona debe aprobar la dependencia.

## Cómo evitar dos caminos de render divergentes
- Cada ruta migra entera: desde ese momento la plantilla del Worker es su único render y las islas no crean filas.
- La lógica (formato, filtros, `saleState`, fechas) se importa de los mismos módulos puros; solo se duplica el marcado.
- Mientras una tarjeta exista en los dos lados, un test compara sus campos visibles y enlaces (pendiente de escribir), y esa convivencia se limita al menor número de tickets posible.
- La caché caduca a medianoche de Madrid; las horas clave de venta las sigue ajustando el cliente.

## Plan de migración (siguientes tickets de BOLO-88)

Nota (BOLO-173): portada y ficha de grupo ya salen del Worker (`worker/ssr.js`), pero en versión reducida que la SPA sustituye. Es una desviación temporal de "la plantilla es el único render" (vigilada por un test de paridad) y no se ha añadido la variable de reversión: se revierte el PR.
1. Base: llevar `html` y la caché a `worker/`, con las cabeceras de `security-headers.js` y los textos de `en.json`; el build genera las islas y sus nombres con hash.
2. `/conciertos/:slug` (una sola entidad, sin filtros).
3. `/bands/:slug` y `/styles/:slug`.
4. Portada y `/entradas` (filtros, venta y reloj como islas).
5. `/favorites` y el resto de vistas de cliente, solo si compensa.

**Reversión**: `run_worker_first` ya es `["/*"]`, así que cada ruta se activa en `worker/index.js`; se añadirá una variable en `wrangler.jsonc` para devolverla a `env.ASSETS` mientras la SPA conserve la vista.

**Criterio de salida por ruta**: contenido y enlaces visibles sin JS, paridad funcional (e2e y axe en verde), JS inicial medido por debajo de 30 KB gzip, Lighthouse sin superar los umbrales actuales y TTFB comprobado en el edge. Si la paridad no baja de 30 KB o el TTFB real empeora de forma apreciable, se para y se revisa esta decisión.

Nota (BOLO-174): `/styles/:slug`, el armazón de `/favorites` y la 404 se pintan también en `worker/ssr.js`.

Isla del ♡ (BOLO-176): el SSR deja huecos `[data-island="fav"]` que `web/src/islands.js` rellena antes (o sin) los datos; la SPA sigue sustituyendo `#listing` (conserva el foco del corazón). Pendiente: quitar esa sustitución (filtros, venta y reloj como islas).
