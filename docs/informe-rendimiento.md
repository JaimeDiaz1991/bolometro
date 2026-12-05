# Informe de rendimiento (BOLO-97)

Presupuesto de rendimiento, medición de laboratorio (Lighthouse CI) y medición con usuarios reales (RUM, Core Web Vitals).
Solo se anotan cifras medidas en este repositorio; lo que no se ha podido medir figura como `PENDIENTE`. No hay cifras de CrUX inventadas.

## Contexto
- Versión base: 0.59.0 (commit `2e15538`, BOLO-95). Medido en local (macOS, Chrome estable, Lighthouse 13.6.0) el 2026-12-05.
- Lighthouse: móvil por defecto (Moto G, Slow 4G simulado: 1,6 Mbps / 150 ms de RTT, CPU x4), 3 ejecuciones por URL, mediana. Servidor: `wrangler dev --local` (sirve en gzip).

## Presupuesto del ticket frente a la realidad
| Concepto | Objetivo del ticket | Medido hoy | Umbral aplicado |
|---|---|---|---|
| JS inicial (gzip) | < 30 KB | 46,9 KB antes de BOLO-97; 50,4 KB después | 51.200 B en Lighthouse (`resource-summary:script:size`); 55.000 B en total con el chunk diferido (`npm run size`) |
| CSS (gzip) | < 15 KB | 4,6 KB | 15.360 B (se cumple el objetivo) |
| LCP (laboratorio móvil) | < 2,0 s | 0,76 s (portada), 1,67 s (grupo), 1,66 s (concierto) | 2000 ms |
| CLS | < 0,05 | 0 | 0,05 |
| TBT | < 150 ms | 0 a 17 ms | 150 ms |

**Desviación:** el objetivo de 30 KB de JS no se cumple. El JS inicial ya superaba 46 KB gzip antes de este ticket (`i18next`, router, calendario, mapa, vistas...). Por eso el umbral aplicado es el mínimo real que pasa hoy (con un pequeño margen), no 30 KB: fijar 30 KB haría fallar el job desde el primer día. La meta de 30 KB sigue vigente y se alcanzaría cargando de forma diferida las vistas poco usadas (calendario, mapa, `/metrics`, `/privacidad`, `/accesibilidad`); no se aborda en este ticket. Cuando se reduzca el JS, hay que bajar los umbrales (`lighthouserc.json` y el script `size` de `package.json`) para no perder el avance.

Los límites en bruto (sin comprimir) no se usan: el JS pesa 154 KB y el CSS 20,5 KB sin comprimir, así que ni siquiera el CSS cumpliría 15 KB en bruto. Se presupuesta la transferencia (gzip).

## Tamaños del build (`npm run build` + `npm run size`)
| | Antes (0.59.0) | Después (BOLO-97) |
|---|---|---|
| JS inicial, bruto | 146.202 B | 154.350 B (aprox.) |
| JS inicial, gzip | 46.937 B | 50.430 B (aprox.) |
| Chunk `web-vitals` (diferido, solo con consentimiento), gzip | no existe | 4,25 KB (11,27 KB bruto) |
| CSS, bruto / gzip | 20.331 B / 4.587 B | 20.514 B / 4.633 B |

El incremento de 3,5 KB gzip en el JS inicial viene del cliente RUM, la sección de vitals de `/metrics` y los textos nuevos. `web-vitals` no pesa en el camino crítico: se carga con `import()` solo si el usuario aceptó la analítica, así que no cuenta en las ejecuciones de laboratorio.

## Lighthouse (mediana de 3 ejecuciones, móvil)
| URL | LCP | CLS | TBT | JS transferido | CSS transferido |
|---|---|---|---|---|---|
| `/` | 757 ms | 0 | 17 ms | 50.355 B | 4.888 B |
| `/bands/raimundo-amador` | 1.670 ms | 0 | 0 ms | 50.355 B | 4.888 B |
| `/conciertos/<slug>` | 1.660 ms | 0 | 0 ms | 50.355 B | 4.888 B |

Estado "antes" de Lighthouse: `PENDIENTE` (no se midió sobre el commit base; solo se midieron los tamaños del build). Escritorio: `PENDIENTE` (el job de CI mide solo móvil, que es el caso exigente). INP no tiene métrica de laboratorio: solo se conoce con RUM. El LCP de CI en runners compartidos puede variar respecto a esta medida local; el grupo (1,67 s) está cerca de los 2,0 s del umbral.

Cómo repetirlo: `npm run build && npm run size && npx lhci autorun` (con Chrome instalado; si no se detecta, `CHROME_PATH=/ruta/a/chrome`). Los informes quedan en `.lighthouseci/reports/` (ignorado por git).

## Coherencia de los presupuestos
`resource-summary:script:size` de Lighthouse es tamaño transferido y el servidor local (`wrangler dev --local`) sí comprime (verificado: `Content-Encoding: gzip`), así que es comparable con `npm run size`, que mide gzip: 55.000 B en `npm run size` (margen sobre lo medido) y 51.200 B en Lighthouse. El patrón `Ready on` de `startServerReadyPattern` se comprobó arrancando `wrangler dev --local --port 8787`. El job `lighthouse` solo corre en `pull_request` y no bloquea el despliegue (el ruido de laboratorio no debe impedir una release); la ficha de concierto medida es de 2027, lejana, y un test avisa si se acerca a caducar.

## Seguimiento: reducir JS hacia 30 KB
Hoy el JS inicial son ~50 KB gzip (objetivo del ticket: 30 KB, no cumplido). Propuesta concreta, en tickets aparte:
1. Cargar con `import()` las vistas que no son la agenda (`/metrics`, `/privacidad`, `/accesibilidad`, `/favorites`) y el calendario: son rutas poco visitadas y salen del bundle inicial (estimación a medir con `npm run size`; objetivo -8 a -12 KB).
2. Diferir `consent-banner`, `analytics`, `vitals` y `toast` hasta el primer favorito o la primera interacción (hoy se cargan al inicio).
3. Cargar i18next con solo el idioma activo y el otro bajo demanda (el JSON del idioma no activo no debería viajar).
4. Revisar `i18next` frente a un traductor mínimo propio (es el mayor candidato individual; medir con `vite build --mode analyze` o `rollup-plugin-visualizer` antes de decidir).
5. Bajar el presupuesto de `npm run size` y de Lighthouse tras cada paso hasta 30.720 B.

## Sesgo de muestra del RUM
El RUM solo recoge a quien ve el aviso de analítica (aparece tras el primer favorito) y lo acepta, y la versión del consentimiento exige volver a aceptar a quien aceptó antes solo favoritos. Es una muestra pequeña y sesgada hacia usuarios que ya interactúan con la agenda: no representa a quien solo lee, y el p75 no es comparable con CrUX. Úsese para tendencias, no como cifra absoluta.

## Qué queda PENDIENTE y es manual
- Medidas Lighthouse «antes» y de escritorio.
- Tabla de p75 reales de `/metrics` (necesita visitantes que acepten).
- Consulta de CrUX (PageSpeed Insights o API con clave propia).
- Publicación del informe en Confluence.
- Validación legal/privacidad del consentimiento versionado.
- Comprobar que el repo permite a Actions ejecutar el job `lighthouse` en PR y ver su primer resultado real en CI.

## RUM (usuarios reales, con consentimiento)
- `web/src/vitals.js` mide LCP, INP y CLS con `web-vitals` solo si hay consentimiento y envía `POST /api/vitals`; el Worker agrega histogramas diarios y `GET /api/vitals` da el p75 por día, ruta y dispositivo. El panel `/metrics` muestra el p75 actual (valor y calificación en texto) y su evolución diaria.
- p75 por ruta y dispositivo: `PENDIENTE`, no hay datos hasta que haya visitantes que acepten la analítica. Copiar aquí la tabla de `/metrics` cuando exista.
- Limitaciones: muestra pequeña y sesgada hacia quien acepta; solo carga inicial (las navegaciones internas de la SPA no se miden aparte); mínimo de 5 muestras por punto.

## CrUX (datos de campo de Chrome)
`PENDIENTE`. Procedimiento: consultar la URL de producción en https://pagespeed.web.dev/ (apartado «Descubre cómo experimentan tu sitio los usuarios reales»), en CrUX Vis, o con la API de CrUX (`chromeuxreport.googleapis.com/v1/records:queryRecord`) con una clave propia que nunca se guarda en el repo. Un `workers.dev` de poco tráfico probablemente no alcance el umbral de datos de CrUX; en ese caso se anota «sin datos CrUX».

## Publicación en Confluence (acción manual)
No se puede hacer en modo autónomo: copiar este informe a una página del espacio y adjuntar los informes de Lighthouse CI (artefacto `lighthouse-report` del job `lighthouse`).
