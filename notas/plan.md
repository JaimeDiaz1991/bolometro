# Plan BOLO-81
- Causa: `data/bands/lagwagon.json`, concierto Madrid (2027-02-20) sin `status` aunque la ticketera (HFMN Crew) muestra «Agotadas» (verificado 2026-12-04).
- La UI ya soporta `sold_out` (etiqueta «Agotado» y botón secundario, `web/src/view.js`/`render.js`); falta el dato.
- Cambio: `status: "sold_out"`, `checked_on` 2026-12-04 + test de datos en `tests/test_concerts.py`.
- Fuera de alcance: comprobación automática de disponibilidad en el pipeline (ticket aparte de verificación de entradas).
