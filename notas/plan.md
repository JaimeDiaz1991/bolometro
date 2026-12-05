# Plan BOLO-63: unificar el formato de precios

Estado actual: `formatPrice` (web/src/format.ts) ya produce `text` (desde/rango/único), `feesText` (incluidos / + gastos / + X € de gastos / nada) y `doorText` (taquilla).
`render.js::priceElement` los une con « · ». La inconsistencia visible: «desde 19,80 €» (minúscula, sin nota) frente a «15 € · + gastos de gestión».

Cambios:
1. Plantilla única con mayúscula inicial: «Desde X €» / «From X €», rango «X € – Y €», único «X €» (locales es/en).
2. Nota de gastos homogénea, siempre tras el importe: incluidos / «+ gastos» (con importe si se conoce) / nada si se desconoce (sin cambios de lógica).
3. Taquilla (`door_min`) siempre visible cuando exista, tras la nota de gastos (ya ocurre; añadir test en la tarjeta).
4. Render: cada parte en su `span` (`.price-amount`, `.price-fees`, `.price-door`) dentro de `.price`, separadas por « · » (texto accesible igual que ahora).
5. Tests: format-price.test.js y render/view; documentar en data/README.md la plantilla.
