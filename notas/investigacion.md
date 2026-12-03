# Investigación BOLO-20: precios de entradas de Itaca Band (comprobado el 2026-12-03)

## Resultado
8 conciertos con `ticket_url` consultados; los 8 muestran precio y se les añadió `price`. Villarrobledo (Viña Rock) no tiene `ticket_url`: sin `price`. Total con precio: 8 de 9.

| Ciudad | min | max | fees_included | door_min | Fuente (página de venta) |
|---|---|---|---|---|---|
| Burgos | 19,80 | null | null | null | https://woutick.com/es/entradas/itaca-en-burgos-anden-56 |
| Valladolid | 19,80 | null | null | null | https://woutick.com/es/entradas/itaca-en-valladolid-porta-caeli |
| Murcia | 19,80 | null | null | null | https://woutick.com/es/entradas/itaca-en-murcia-gbc |
| Zaragoza | 19,80 | null | null | null | https://woutick.com/es/entradas/itaca-en-zaragoza-sala-lopez |
| Bilbao | 19,80 | null | null | null | https://woutick.com/es/entradas/itaca-en-bilbao-stage-live |
| Mislata | 15,00 | 15,00 | false | null | https://www.ticketvip.es/evento-entradas-itaca-band-valencia-2027 |
| Madrid | 19,80 | null | null | null | https://woutick.com/es/entradas/itaca-en-madrid-mon |
| L'Hospitalet | 19,80 | null | null | null | https://woutick.com/es/entradas/itaca-en-barcelona-salamandra |
| Villarrobledo | sin price (sin ticket_url) | | | | |

## Qué decía cada página
- Woutick (7 páginas): solo «Desde 19,80 €». No indican máximo, ni si incluye gastos de gestión, ni precio en taquilla; por eso `max`, `fees_included` y `door_min` son null. «Desde» se interpreta como precio mínimo (max ausente = «desde»).
- TicketVIP (Mislata): única tarifa «Entrada General» 15,00 €, y aparte un cargo de gestión de 1,50 € por entrada (total 16,50 €, no publicado como tal). Por eso min = max = 15 y `fees_included: false`. Hay un seguro de devolución opcional de 2,00 € (no cuenta). Sin precio en puerta.
- No se consultó la web oficial ni las salas: las páginas de venta ya daban el precio y la web oficial solo enlaza a ellas.

## Dudas
- En Woutick, 19,80 € puede incluir ya los gastos o no; la página no lo dice (null). Conviene revisarlo en el proceso de compra.
- Posible precio distinto por tramos que no se vea en la página; las lecturas fueron por extracción automática de texto.
- Los 19,80 € idénticos en 7 salas sugieren un precio de lanzamiento común; puede cambiar.

---

# Investigación BOLO-16: horas de Itaca Band (comprobado el 2026-12-02)

(Portada a los nombres en inglés tras BOLO-4/BOLO-5: `hora` -> `time`, `puertas` -> `doors`, `fuente` -> `source`; las horas no cambian.)

(La investigación anterior, BOLO-1, queda más abajo sin cambios, salvo que sus `time: null` por discrepancia se resuelven aquí.)

## Resultado
Horas (puertas y comienzo) halladas en 8 de 9 registros. Villarrobledo queda en null.

| Ciudad | Fecha | Puertas | Comienzo | Fuente de la hora |
|---|---|---|---|---|
| Burgos | 2027-02-05 | 20:00 | 21:00 | https://woutick.com/es/entradas/itaca-en-burgos-anden-56 |
| Valladolid | 2027-02-06 | 20:00 | 21:00 | https://woutick.com/es/entradas/itaca-en-valladolid-porta-caeli |
| Murcia | 2027-03-06 | 21:00 | 21:30 | https://woutick.com/es/entradas/itaca-en-murcia-gbc |
| Zaragoza | 2027-03-13 | 20:00 | 21:00 | https://woutick.com/es/entradas/itaca-en-zaragoza-sala-lopez |
| Bilbao | 2027-04-09 | 20:00 | 21:00 | https://woutick.com/es/entradas/itaca-en-bilbao-stage-live |
| Mislata | 2027-04-17 | 20:30 | 21:30 | https://www.ticketvip.es/evento-entradas-itaca-band-valencia-2027 («Apertura de puertas: 20:30», «Hora del espectáculo: 21:30») |
| Villarrobledo | 2027-04-29 | null | null | no publicada (día de actuación sin confirmar) |
| Madrid | 2027-11-05 | 20:00 | 21:00 | https://woutick.com/es/entradas/itaca-en-madrid-mon |
| L'Hospitalet | 2027-12-10 | 20:00 | 21:00 | https://woutick.com/es/entradas/itaca-en-barcelona-salamandra |

En woutick, «Apertura de puertas» es la etiqueta de puertas y «El dd/mm/aaaa a las HH:MM» de la cabecera es el comienzo.
Las 21:00 que ya había en Zaragoza, Bilbao y Madrid son comienzo (no se movieron); se añadió puertas 20:00.
Como la hora viene de `ticket_url`, no se añadió nada a `sources[]` ni se cambió `fuente`.

## Fuentes consultadas
- Ficha https://itacaband.com/event/itaca-band-en-burgos-anden-56/: solo fecha, sin hora.
- https://itacaband.com/conciertos/: una hora sin etiquetar por concierto (Barcelona 20:30, Madrid 21:00, Mislata 20:30, Bilbao 21:00, Zaragoza 21:00, Murcia 21:00, Valladolid 20:00; Burgos sin hora). No distingue puertas de comienzo, por eso no se usó como dato. En varias salas coincide con puertas.
- woutick (6 páginas) y ticketvip (1 página): tabla de arriba.
- No se consultó Songkick ni la web de las salas: las horas ya salían de la página de venta.

## Dudas
- L'Hospitalet: itacaband.com/conciertos/ muestra 20:30 y woutick da puertas 20:00 / comienzo 21:00. Se usó woutick (etiquetado). Conviene revisar.
- Las lecturas se hicieron con extracción automática de texto; las horas pueden cambiar, revisar antes del concierto.
- Villarrobledo (Viña Rock): sin cartel por días, hora null.

---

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
