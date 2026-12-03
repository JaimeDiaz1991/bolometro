# Spike BOLO-37: ¿migrar los datos a Cloudflare D1?

## 1. Contexto
Hoy los datos viven en `data/*.json` (fuente de verdad en git). `scripts/build-data-index.mjs` los empaqueta en
`worker/data-index.generated.js` y el Worker los lee a través de `worker/repository.js` (async, contrato:
`listBands`, `getBand`, `listConcerts`, `listStyles`, `related`). Este spike evalúa si D1 (SQLite gestionado de
Cloudflare) compensa, sin cambiar el comportamiento actual. Solo se entrega informe y un esquema ilustrativo.

## 1.1 Volumen actual (medido)
| Dato | Valor |
|---|---|
| Grupos | 4 |
| Conciertos | 28 (11 + 9 + 4 + 4) |
| Estilos | 16 |
| `data/` (JSON) | ~16,9 KB (grupos 15,1 KB + estilos 1,8 KB) |
| `worker/data-index.generated.js` | ~12,9 KB (~2,5 KB comprimido con gzip) |

## 1.2 Volumen proyectado (supuestos, no medidas)
Supuesto: ~4 KB de JSON por grupo (la media actual es ~3,8 KB), ~7 conciertos por grupo, bundle generado ~3 KB por
grupo sin comprimir y ~0,6 KB comprimido.

| Grupos | Conciertos (filas) | Bundle sin comprimir | Bundle comprimido |
|---|---|---|---|
| 50 | ~350 | ~150 KB | ~30 KB |
| 500 | ~3.500 | ~1,5 MB | ~300 KB |
| 5.000 | ~35.000 | ~15 MB | ~3 MB |

Con unas 5 filas auxiliares por grupo (estilos, fuentes, confirmaciones) las filas totales serían del orden de
decenas de miles a 5.000 grupos: trivial para SQLite.

## 2. Límites y precios de D1
Cifras citadas de memoria, sin acceso a internet durante el spike. **Todas por verificar en la documentación oficial**
(developers.cloudflare.com/d1/platform/pricing, /d1/platform/limits y /workers/platform/limits) antes de decidir:
- Plan gratuito: cuota diaria de filas leídas y de filas escritas, y almacenamiento total por cuenta y por base
  de datos: **verificar en la documentación oficial**.
- Plan de pago: facturación por filas leídas/escritas y almacenamiento sobre una cantidad incluida:
  **verificar en la documentación oficial**.
- Tamaño máximo de fila/valor (del orden de 1-2 MB): **verificar en la documentación oficial**.
- Tamaño máximo del Worker (bundle) comprimido, distinto en plan gratuito y de pago: **verificar en la
  documentación oficial**.
- Aviso importante: las consultas sin índice cuentan todas las filas escaneadas como leídas, por eso el esquema
  define índices.

## 3. Pros y contras
Pros de D1:
- Consultas SQL (filtrar por fecha, grupo o estilo en la base de datos en lugar de en memoria).
- Escribir datos sin redeploy del Worker.
- Escala a muchos más grupos sin inflar el bundle.

Contras:
- Latencia de una consulta de red frente a datos ya en memoria del isolate, y consumo de la cuota de lecturas.
- Más complejidad: binding, migraciones, entorno local de D1/miniflare para los tests.
- Se pierde un bundle estático sin I/O (más simple, rápido y determinista).
- ETag y caché: hoy dependen de datos inmutables por despliegue; con D1 habría que invalidar o derivar la versión
  de los datos (p. ej. `max(updated_on)`).
- Orden de despliegue: las migraciones deben aplicarse antes o después del código según el cambio.
- Hoy `data/*.json` en git es la fuente de verdad con validación en Python y revisión por PR; D1 obligaría a
  mantener ese pipeline y generar el seed, o a perder esas garantías.
- `related.js`, `hasStyle`, `seo.js` y el sitemap operan sobre el repositorio en memoria: habría que cargar
  grupos y estilos de una vez o reescribirlos en SQL.

## 4. Esquema
Ver [`worker/d1/schema.sql`](../worker/d1/schema.sql): `styles`, `bands`, `band_styles` (con `is_primary`),
`band_sources`, `concerts`, `concert_confirmations`, con índices en `concerts(date)`, `concerts(band_slug, date)` y
`band_styles(style_slug)`. Es ilustrativo: no se ejecuta ni hay binding `d1_databases` en `wrangler.jsonc`.
`tests-js/d1-schema.test.js` comprueba su estructura básica.

## 5. Estrategia de migración (si se decide)
1. Mantener `data/*.json` como fuente de verdad en git.
2. Un script genera el SQL de seed (análogo a `build-data-index.mjs`) y lo aplica en el deploy.
3. `createRepository` ya es async: se añade `createD1Repository(env.DB)` con el mismo contrato.
4. Fases: (a) doble implementación tras un flag; (b) tests de contrato compartidos que corren sobre ambas;
   (c) cambiar `defaultRepository` y retirar el bundle.

## 6. Recomendación
**No migrar ahora.** Con 4 grupos y ~13 KB de bundle, el bundle estático es más rápido, barato y simple, y encaja
con el flujo actual de datos en git.

Umbral para reabrir la decisión (propuesto, a validar con las cifras verificadas): cuando se cumpla alguna de:
- más de ~200 grupos, o bundle de datos de más de ~1 MB comprimido;
- necesidad de editar datos sin redeploy;
- más de ~30 s de build/deploy atribuibles a los datos.

Según la proyección, el umbral de bundle se alcanzaría mucho más allá de 500 grupos; el de ~200 grupos es el
criterio operativo más probable.
