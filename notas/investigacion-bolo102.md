# BOLO-102: nota sobre precios de agregador

Precios con `price.source` en laganzua.net (agregador, no ticketera), todos con `checked_on` 2026-12-04:
celtas-cortos Barcelona (40,70) y Tarragona (39,50), jorge-pardo Madrid (28,50), raimundo-amador Valencia (39,60)
y the-next-movement Barcelona (25,34). El esquema solo exige una URL https en `price.source` (donde se leyó el precio), así que
se indica el agregador de forma honesta. Son precios «desde» de agregador, pendientes de contraste por el monitor
(`python3 -m src.ticket_monitor --online --write`), que los sustituirá por el de la ticketera; caducan a los 14 días.
Los de celtas-cortos Barcelona y Tarragona son el criterio de aceptación del ticket.

sfdk Madrid: se mantiene `tickets.baila.fm` (lo enlaza la web oficial) y se añade
`https://sfdkoficial.com/event/gira-sfdk-madrid-movistar-arena/` a `confirmed_by`.
