# BOLO-53: cabecera del calendario «Febrero De 2027»

Causa: `text-transform: capitalize` en `.month-title` y `.month-heading` ponía en mayúscula «De».
Fix: `monthTitle()` (web/src/calendar.js) capitaliza solo la primera letra; se usa en el título del calendario y en el h3 de mes; se quita el capitalize del CSS. `monthLabel` (minúscula) se mantiene para aria-labels y frases.
Tests: tests-js/calendar.test.js. Sin datos externos (no hubo investigador). El fix era trivial: no se delegó al planificador ni al programador.
Revisor: APROBADO.
