# BOLO-60: etiquetas de Compartir y Calendario

Verificación: lo pedido ya está implementado (BOLO-96), sin cambios de código.
- Compartir / Calendario / Google Calendar: `aria-label` con grupo, sala, ciudad y fecha larga («Compartir concierto de Ginebras en La Riviera, Madrid, jueves 4 de marzo de 2027»; test en `tests-js/share-render.test.js`, snapshot ARIA en `e2e/aria.spec.js`).
- Mes anterior/siguiente: nombran el mes destino (`prevMonth`/`nextMonth`).
- Día: `aria-pressed` en el botón seleccionado y `aria-current="date"` en hoy (`calendar-render.js`).
- «Solo favoritos» deshabilitado: `--text-muted` sobre `--surface` (#5c534a/#fff ≈ 7.6:1 claro; #b8ada2/#1f1a17 oscuro, >AA).
Tests: pytest 397 OK, npm test OK, build OK. Sin datos externos.
