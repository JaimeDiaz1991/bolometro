# Investigación BOLO-1: próximos conciertos de Itaca Band

Fecha de comprobación: 2026-12-02. Resultado: `data/conciertos-itaca-band.json` con **9 conciertos futuros**
(8 salas de la gira de presentación del disco «Jaleo» + 1 festival). Se encontraron 10; El Gorrino de San Antón
se retiró por tener una sola fuente (ver «Decisión del orquestador» al final).

## Identidad del artista
- Web oficial: https://itacaband.com/ (banner «Bienvenidos al Jaleo. Próximo disco, 13 de noviembre»; enlaza a Instagram `itacaband`).
- Banda catalana, de Montcada i Reixac (área de Barcelona), según Time Out
  (https://www.timeout.com/barcelona/music/la-placa-del-folk-2015-itaca-band) y el archivo del Grec
  (https://www.barcelona.cat/grec/arxiugrec/en/show/itaca-band). Estilo: reggae, ska, cumbia y ritmos latinos
  (FestApp: https://festapp.io/es/artists/itaca-band), no rumba propiamente; el ticket decía «presumiblemente rumba/pop-rock».
- Homónimo descartado: «Ithaca» (Bandsintown 644398), artista distinto. Songkick 5865089 y la web oficial corresponden a la misma banda
  (coinciden fechas pasadas: Pirata Beach Fest Gandía y Noches de Luna en Arenas de San Pedro, ambos en 2026).

## Fuentes consultadas
| Fuente | Resultado |
|---|---|
| https://itacaband.com/conciertos/ y https://itacaband.com/event_listing_category/conciertos/ (página 1 de 4, orden descendente) | 8 fechas en 2027 y fechas pasadas de 2026. |
| Fichas de evento en itacaband.com/event/... (las 8) | Fecha, hora y enlace de entradas de cada concierto. |
| Woutick (7 fichas, enlazadas desde la web oficial) | Confirma fecha y recinto de 7 conciertos; entradas a la venta desde 19,80 €. |
| TicketVIP (Valencia) | Confirma 17/04/2027 en Sala Repvblicca, Mislata. |
| Songkick, calendario del artista | 2 próximos: El Gorrino de San Antón (Villamalea, 15-16 ene 2027) y Viña Rock (Villarrobledo, 29 abr-1 may 2027). No muestra las 8 salas. |
| Songkick, fichas de los dos festivales | Itaca Band en el cartel de ambos. |
| La Ganzúa, noticia del 3 nov 2026 sobre el cartel de Viña Rock 2027 | Confirma a Itaca Band en Viña Rock 2027. |
| Bandsintown (https://www.bandsintown.com/a/1881155-itaca-band) | HTTP 403; según el buscador, «sin conciertos próximos». No usado. |
| Hypebot/JamBase/Tomaticket/Apple Music | Datos de 2026 ya pasados o «sin eventos». No usados. |
| Instagram, Facebook, X | No consultables sin sesión; los enlaces de Facebook/X de la web oficial son marcadores vacíos. |

## Criterios aplicados
- `fuente`: la ficha del evento en la web oficial; para los festivales, Songkick (Gorrino) y La Ganzúa (Viña Rock).
- `url_entradas`: el enlace que pone la propia web oficial (Woutick o TicketVIP). Para los festivales queda `null`: no vi una URL de compra concreta.
- `hora`: solo cuando la web oficial y la ticketera coinciden. Si no coinciden o solo hay una fuente, queda `null` (detalle abajo).
- Festivales de varios días: `fecha` = primer día del festival y en `recinto` se avisa de que el día de actuación no está confirmado.

## Discrepancias
| Concierto | Web oficial | Ticketera | Decisión |
|---|---|---|---|
| Burgos 2027-02-05 | sin hora | Woutick 21:00 | `hora: null` (solo una fuente) |
| Valladolid 2027-02-06 | 20:00 | Woutick 21:00 | `hora: null` |
| Murcia 2027-03-06 | 21:00 | Woutick 21:30 | `hora: null` |
| Mislata 2027-04-17 | 20:30 | TicketVIP 21:30 | `hora: null` |
| Salamandra 2027-12-10 | 20:30 | Woutick 21:00 | `hora: null` |
| Zaragoza, Bilbao, Madrid | 21:00 | Woutick 21:00 | `hora: "21:00"` (Woutick: puertas 20:00 en Zaragoza y Bilbao) |

- **Ciudad de Salamandra**: la web oficial dice «Barcelona», pero Woutick sitúa la sala en L'Hospitalet de Llobregat (CP 08907). Se usa «L'Hospitalet de Llobregat (Barcelona)».
- **Murcia «GBC»**: Woutick lo llama «Sala de conciertos Garaje Beat Club». Se usa «GBC (Garaje Beat Club)».
- **Madrid**: la web oficial dice «Sala Mon» y Woutick «Mon Madrid».
- **Error en la web oficial (ya pasado)**: el evento de Pirata Madrid (2026-10-02) usa un slug de Borriol. No afecta porque es pasado.

## Huecos y dudas
- **El Gorrino de San Antón (Villamalea)**: lo da **una sola fuente** (Songkick). No aparece en la web oficial ni en ninguna otra página que encontrara. La descripción de Songkick dice «Albacete», pero la ficha sitúa el festival en Villamalea (provincia de Albacete). **Confianza baja.**
- **Viña Rock 2027**: dos fuentes (Songkick y La Ganzúa). Todavía no se ha publicado qué día toca cada grupo y la web oficial de la banda no lo anuncia.
- **Salas de 2027**: la web oficial y la ticketera coinciden en fecha y recinto. **Confianza alta.** La gira es muy larga (Madrid en noviembre y Barcelona en diciembre de 2027), pero así lo indican las dos fuentes.
- No se pudieron comprobar las redes sociales (Instagram) por falta de acceso.

## Decisión del orquestador (2026-12-02)
Se retira el registro de El Gorrino de San Antón (Villamalea, 2027-01-15): solo aparecía en Songkick, sin confirmación en la web oficial ni en otra fuente. Viña Rock se mantiene (Songkick + La Ganzúa), indicando en el recinto que el día exacto aún no está confirmado.
