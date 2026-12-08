# BOLO-112: QA final

Capturas: `notas/capturas/bolo-112-{antes,despues}-{movil,escritorio}.jpg` (antes = main en 2c3064e).

## Medición de laboratorio (Chromium local, `wrangler dev`, mediana de 3)
Móvil emulado (Pixel 5, CPU x4); escritorio sin limitar. Tomada antes de los últimos arreglos de maquetación móvil.
No es Lighthouse ni datos de campo: el INP es la duración máxima de evento al abrir filtros y elegir ciudad,
y el LCP en local no incluye red real.

| | LCP antes → después | CLS antes → después | INP aprox. antes → después |
|---|---|---|---|
| Móvil | 64 → 88 ms | 0,000 → 0,000 | 104 → 96 ms |
| Escritorio | 44 → 48 ms | 0,376 → 0,071 | 96 → 160 ms |

## Pendiente de revisión manual
Safari iOS y Chrome Android reales, VoiceOver, zoom al 200 %, Safari/Firefox (alternativas a `closedby`,
`animation-timeline`, anclaje y `base-select`). `::scroll-button` no está implementado.
