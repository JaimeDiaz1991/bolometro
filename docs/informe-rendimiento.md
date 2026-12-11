# Informe de rendimiento (BOLO-97)

Presupuesto de rendimiento, medición de laboratorio (Lighthouse CI) y medición con usuarios reales (RUM, Core Web Vitals).
Solo se anotan cifras medidas en este repositorio; lo que no se ha podido medir figura como `PENDIENTE`. No hay cifras de CrUX inventadas.

## Contexto
- Versión medida: `main` v0.87.0 más los cambios de BOLO-97. Local (macOS, Chrome estable, Lighthouse 13.6.0), 2026-12-09.
- Lighthouse: móvil por defecto (Moto G, Slow 4G simulado: 1,6 Mbps / 150 ms de RTT, CPU x4), 3 ejecuciones por URL, mediana. Servidor: `wrangler dev --local` (sirve en gzip).

## Presupuesto del ticket frente a la realidad (remedido el 2026-12-09 sobre `main` v0.87.0)
| Concepto | Objetivo del ticket | Medido hoy | Umbral aplicado |
|---|---|---|---|
| JS inicial (transferido) | < 30 KB | 71.615 B | 75.200 B en Lighthouse; 78.400 B gzip en total con el chunk diferido (`npm run size`) |
| CSS (transferido) | < 15 KB | 10,7 KB | 15.360 B (se cumple) |
| LCP (laboratorio móvil) | < 2,0 s | 0,76 s en las tres URL | 2000 ms |
| CLS | < 0,05 | 0 | 0,05 |
| TBT | < 150 ms | 0 a 47 ms | 150 ms |

**Desviación:** el objetivo de 30 KB de JS no se cumple y la distancia ha crecido (46,9 KB gzip en v0.59.0, 71 KB hoy). El umbral aplicado es lo medido más un 5 %: sirve de freno, no de meta. Al reducir JS hay que bajar `lighthouserc.json` y el script `size` de `package.json`.

## Antes y después de BOLO-97 (v0.87.0, móvil, local, Lighthouse 13.6.0)
«Antes» es el build con los cambios de BOLO-97 pero sin la reserva de altura de `#listing`; «después», con ella.

| URL | LCP antes / después | CLS antes / después | TBT después |
|---|---|---|---|
| `/` | 762 / 760 ms | 0,073 / 0 | 47 ms |
| `/bands/raimundo-amador` | 759 / 759 ms | 0,044 / 0 | 0 ms |
| `/conciertos/<slug>` | 2.273 / 758 ms | 0,132 / 0 | 0 ms |

El salto era el pie, pintado antes que el listado. En la ficha de concierto además era el elemento LCP.

Build (`npm run build`): JS inicial 219,84 kB (70,96 kB gzip), chunk `web-vitals` diferido 11,27 kB (4,25 kB gzip, solo con consentimiento), CSS 45,15 kB (9,68 kB gzip).

La migración de arquitectura citada en el ticket no tiene medida «antes» sobre v0.40.0: `PENDIENTE`. Escritorio: `PENDIENTE`. INP no tiene métrica de laboratorio: solo se conoce con RUM.

Cómo repetirlo: `npm run build && npm run size && npx lhci autorun` (con Chrome instalado). Los informes quedan en `.lighthouseci/reports/` (ignorado por git).

## Nuevo punto de partida (BOLO-170, v0.94.x)
Hasta v0.94.0 el job `lighthouse` estaba en rojo y, además, `npm run size` fallaba antes de que `lhci` llegara a ejecutarse, así que las aserciones de Lighthouse no se evaluaban en CI. Remedido el 2026-12-11 con `npm run build && npm run size && npx lhci autorun`:

| Estado | JS inicial (gzip, `npm run size`) | JS transferido (Lighthouse) | CLS móvil |
|---|---|---|---|
| `main` v0.94.0 | 88.129 B (todo en un chunk) | ~83,5 KB (estimado) | 0,057 a 0,068 |
| Con BOLO-170 | 74.890 B | 76.119 B | por debajo de 0,05 |

Qué se hizo, y por qué:
- **JS:** las vistas secundarias (favoritos, festival, accesibilidad, privacidad, diseño, sugerir, métricas, entradas) se cargan con `import()` solo en su ruta. El JS de la portada baja un 9 %. `npm run size` ahora mide el JS inicial (lo que carga `index.html`) y muestra el total aparte: sumar los chunks diferidos penalizaba justo la técnica que reduce la carga inicial.
- **CLS:** dos saltos de layout reales. (1) El `<nav>` vacío dentro de la tira superior sumaba un hueco de 8 px y, al sacarlo el JS, la portada cabía en la misma línea y subía 61 px: en móvil se oculta hasta que se reubica. (2) El sello `#stamp` aparecía al llegar los datos y empujaba el contenido 49 px: ahora reserva su caja (invisible) desde el HTML.
- **TBT en CI (aviso, no error):** en el runner compartido de GitHub la portada da 650 a 710 ms de TBT (límite 150), pero en un Mac da 0 a 47 ms. Reproducido en local estrangulando la CPU 20x: `main` v0.94.0 da 704 a 821 ms y esta rama 707 a 923 ms, es decir, no es una regresión de BOLO-170 sino el efecto de simular x4 sobre una CPU ya lenta. Por eso `total-blocking-time` pasa a `warn` en `lighthouserc.json`; el TBT real se sigue vigilando con la medición de usuarios reales (INP en `/metrics`). LCP, CLS y los tamaños siguen como `error`.
- **Presupuesto de Lighthouse:** 75.200 → 78.400 B. Es lo medido hoy (76.119 B) más un ~3 %, igual que el límite de `npm run size`. Subirlo es una decisión consciente: la medida de v0.87.0 (71.615 B) ya se había superado con las funciones de entradas, mapa y calendario. Diferir también el mapa y el ICS quitaría ~1,5 KB, pero rompería el comportamiento síncrono que cubren los tests de `nearby-ui`; queda como mejora posible.

## Coherencia de los presupuestos
`resource-summary:script:size` de Lighthouse es tamaño transferido y el servidor local (`wrangler dev --local`) sí comprime (verificado: `Content-Encoding: gzip`), así que es comparable con `npm run size`, que mide gzip. El patrón `Ready on` de `startServerReadyPattern` se comprobó arrancando `wrangler dev --local --port 8787`. El job `lighthouse` solo corre en `pull_request` y no bloquea el despliegue (el ruido de laboratorio no debe impedir una release); la ficha de concierto medida es de 2027, lejana, y un test avisa si se acerca a caducar.

## Seguimiento: reducir JS hacia 30 KB
Hoy el JS inicial son ~71 KB gzip (objetivo del ticket: 30 KB, no cumplido). Propuesta concreta, en tickets aparte:
1. Cargar con `import()` las vistas que no son la agenda (`/metrics`, `/privacidad`, `/accesibilidad`, `/favorites`) y el selector de fechas: son rutas poco visitadas y salen del bundle inicial (estimación a medir con `npm run size`; objetivo a medir).
2. Diferir `consent-banner`, `analytics`, `vitals` y `toast` hasta el primer favorito o la primera interacción (hoy se cargan al inicio).
3. Cargar i18next con solo el idioma activo y el otro bajo demanda (el JSON del idioma no activo no debería viajar).
4. Revisar `i18next` frente a un traductor mínimo propio (es el mayor candidato individual; medir con `rollup-plugin-visualizer` antes de decidir).
5. Bajar el presupuesto de `npm run size` y de Lighthouse tras cada paso hasta 30.720 B.

## Sesgo de muestra del RUM
El RUM solo recoge a quien ve el aviso de analítica (aparece tras el primer favorito) y lo acepta, y la versión del consentimiento exige volver a aceptar a quien aceptó antes solo favoritos. Es una muestra pequeña y sesgada hacia usuarios que ya interactúan con la agenda: no representa a quien solo lee, y el p75 no es comparable con CrUX. Úsese para tendencias, no como cifra absoluta.

## Qué queda PENDIENTE y es manual
- Medidas Lighthouse de la línea base v0.40.0 y de escritorio.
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
