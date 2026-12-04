# BOLO-61 investigacion (comprobado 2026-12-04)

## Grupos creados
- `mago-de-oz` (metal; secundario folk): Zaragoza 2027-05-22, Sala Multiusos del Auditorio (Certamen Pop Rock con Stratovarius y Obus).
  Fuentes: laganzua.net, conciertos.club, taquilla.com (esta ultima como ticket_url, muestra "22 de mayo" sin ano). Hora: laganzua 20:30 vs conciertos.club 20:00 vs laganzua (ficha Stratovarius) 20:00 -> `time` null. Precio desde 49,50 (no guardado).
- `viva-suecia` (indie; secundario pop): Barcelona 2027-01-16, Palau Sant Jordi, 21:00, puertas 19:00 (koobit y feverup). Fuentes: koobit.com, feverup.com (ticket), laganzua.net.
- `celtas-cortos` (folk; secundario rock): Barcelona 2027-04-02 Razzmatazz 1 (21:00, conciertos.club; laganzua sin hora; ticket via oneboxtds sin enlace directo -> ticket_url null) y Tarragona 2027-04-17 Tarraco Arena (laganzua 19:00 vs eventworld 21:00 -> hora null).

## Dudas
- Celtas Cortos Tarragona: El Corte Ingles lo lista como "Rock & Burg (artista sorpresa + Celtas Cortos)"; no se uso su URL por no poder abrirla (403). eventworld devolvio 403 al abrirlo; se uso lo visto en el resultado de busqueda.
- Celtas Cortos Conil (2027-08-14, La Mina, 0,00 EUR) descartado: solo una fuente (laganzua).
- Cobertura de estilos: metal 1 (Mago de Oz), indie 1, folk 2 (Celtas Cortos primario, Mago de Oz secundario). Estilo "rock" ya existe en styles.json; no se propone ninguno nuevo.
- Stratovarius (power metal finlandes) tiene 5 fechas en Espana en mayo 2027; no se creo (fuera del alcance de 3-4 grupos; candidato para otro ticket).

## Homonimos descartados
- Mago de Oz vs Kabrones (banda de ex-miembros de Mago de Oz, gira 2026-27: Barcelona 30-01, Madrid 06-03): son otro grupo, no se incluyen sus fechas. Tambien descartadas fechas de Bogota 2027 (fuera de Espana).
- Izal (separado en 2022; Mikel Izal en solitario, sin gira 2027): no se creo. Izaro/Ismael Gonzalez aparecieron en la busqueda y no son Izal.
- Viva Suecia: grupo murciano; sin homonimos relevantes. Celtas Cortos: Valladolid (1987), sin homonimos.
