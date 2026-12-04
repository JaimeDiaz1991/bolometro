# Investigación BOLO-83: venta oficial de 5 conciertos de Ginebras

Fecha de comprobación: 2026-12-04. Gira «Donde nada es para tanto»: los eventos listados por la web de Sala Capitol, Razzmatazz, Pandora y Crashmusic llevan el nombre de la gira, por lo que no hay duda de homónimo.

Fechas: las 5 son futuras (2027-02-05, 2027-02-27, 2027-03-12, 2027-03-13, 2027-04-24). No hay nada que descartar por fecha pasada.

Nota de método: las páginas se leyeron con una herramienta que resume el HTML; los enlaces de botón solo se obtienen cuando salen en el texto. Las páginas de Enterticket (`venta.enterticket.es`) se leyeron; OneBox y dice.fm devolvieron 403.

## Resumen de propuesta

| Concierto | ticket_url propuesto | Confianza |
|---|---|---|
| Barcelona 2027-02-27 | https://www.festival-millenni.com/concert/ginebras-2/ | Media (ver duda) |
| Sevilla 2027-03-12 | https://entradas.crashmusic.es/event/concierto-ginebras-sevilla-pandora-viernes-12-de-marzo | Alta |
| Málaga 2027-03-13 | https://entradas.crashmusic.es/event/concierto-ginebras-malaga-sala-trinchera-sabado-13-de-marzo | Alta |
| La Zubia 2027-04-24 | https://entradas.crashmusic.es/event/concierto-ginebras-granada-sala-industrial-copera-sabado-24-de-abril | Alta |
| Santiago 2027-02-05 | https://www.bringthenoise.events/evento/ginebras-santiago-de-compostela-2027/ | Media (ver duda) |

Ninguna URL es de Songkick, laganzua ni de la ficha de taquilla.com. Crashmusic es la ticketera que enlaza la propia web de Pandora y la de La Trinchera; sus eventos aparecen también en `venta.enterticket.es`.

## 1. Barcelona, Sala Razzmatazz 1, 2027-02-27

- Hora: 21:00 (puertas 19:30). Fuente oficial: https://www.salarazzmatazz.com/agenda/27-02-2027-ginebras/ (Sala 1, anticipada 25 € + gastos).
- ticket_url propuesto: https://www.festival-millenni.com/concert/ginebras-2/ . Es el enlace «Entradas» de la agenda oficial de Razzmatazz. Esa página tiene botón «Comprar entradas» a OneBox: `https://tickets.oneboxtds.com/festival-millenni/select/2852800?hl=es-ES` (403, no pude abrirlo; la página indica 21:00 y venta desde el 7 de mayo).
- Precio: min 25, max 25, EUR, fees: null (la sala dice «+ gastos», importe no publicado), fees_included: false. Fuente: salarazzmatazz.com (URL de arriba), checked_on 2026-12-04. Otras cifras (taquilla.com 25,00 € DiceFM; Songkick 27,81 € DICE; jacksonlive 28,00 €) son de agregadores.
- Fuentes consultadas: salarazzmatazz.com (oficial), festival-millenni.com, taquilla.com (DiceFM, 21:00), Songkick (DICE, on sale), laganzua (21:00; enlace de afiliado ticketmaster.evyy.net, no usar).
- Para `source`/`confirmed_by` (hosts distintos): salarazzmatazz.com + festival-millenni.com (o taquilla.com).
- Dudas: (a) No encontré URL directa de DICE para esta fecha (dice.fm 403, no sale en buscadores); taquilla/Songkick dicen que el vendedor es DICE, mientras que la sala enlaza a OneBox/festival-millenni. Si el orquestador prefiere no enlazar un dominio de festival, dejar `null` y documentarlo. (b) Songkick y Concert Archives dan 26/02 para Razzmatazz; sala, taquilla y laganzua dicen 27/02, que se mantiene.

## 2. Sevilla, Sala Pandora, 2027-03-12

- Hora: 21:00 (puertas 20:00). Fuentes: https://pandorasevilla.com/agenda/ginebras-12-03-2027/ (21:00 a 23:00) y la página de Crashmusic (apertura 20:00, inicio 21:00).
- ticket_url: https://entradas.crashmusic.es/event/concierto-ginebras-sevilla-pandora-viernes-12-de-marzo (botón «Entradas y reservados» de la web de Pandora; abre el evento correcto: Sala Pandora, 12/03/2027).
- Precio: 24,20 € (Enterticket `https://venta.enterticket.es/buy/?id=56360&theme=dark&color=FF0A0A`, «GG incluidos»). min 24.2, max 24.2, EUR, fees_included: true, fees: null. checked_on 2026-12-04. La página de Crashmusic no muestra precio. taquilla.com y hoysevilla dicen «desde 22 €» (agregador, no se usa).
- Fuentes consultadas: pandorasevilla.com (oficial), entradas.crashmusic.es, venta.enterticket.es, taquilla.com, hoysevilla.app, laganzua, jacksonlive.
- `source`: pandorasevilla.com/agenda/ginebras-12-03-2027/ ; `confirmed_by`: entradas.crashmusic.es y/o taquilla.com.
- Nota: la ficha del grupo en pandorasevilla.com lo rotula «Próximamente en Pandora», pero el evento tiene botón de entradas y venta abierta. Agotado: no consta.

## 3. Málaga, Sala La Trinchera, 2027-03-13

- Hora: 22:00 (puertas 21:00). Fuente: página de Crashmusic (apertura 21:00, inicio 22:00); taquilla.com también 22:00. Laganzua y StubHub dicen 21:00 (agregadores); se elige la ticketera. La ficha de la sala https://salatrinchera.com/13-03-donde-nada-es-para-tanto-de-ginebras/ no da hora.
- ticket_url: https://entradas.crashmusic.es/event/concierto-ginebras-malaga-sala-trinchera-sabado-13-de-marzo . La web de la sala enlaza a ese evento (con `/preview/event/...`; usar la pública sin `/preview`). Aparece también en https://entradas.crashmusic.es/grouping-event/malaga .
- Precio: 24,20 € (Enterticket `https://venta.enterticket.es/buy/?id=56363&theme=dark&color=FF0A0A`; el resumen muestra gastos 0,00 sin entradas seleccionadas, no confirma gastos incluidos: `fees_included: null`, `fees: null`). checked_on 2026-12-04.
- Fuentes consultadas: salatrinchera.com (oficial), entradas.crashmusic.es, venta.enterticket.es, taquilla.com, laganzua, jacksonlive, StubHub (reventa, descartada).
- `source`: salatrinchera.com/13-03-donde-nada-es-para-tanto-de-ginebras/ ; `confirmed_by`: entradas.crashmusic.es.

## 4. La Zubia (Granada), Sala Industrial Copera, 2027-04-24

- Hora: 21:00 (puertas 20:00). Fuente: página de Crashmusic (apertura 20:00, inicio 21:00); taquilla.com y laganzua 21:00.
- ticket_url: https://entradas.crashmusic.es/event/concierto-ginebras-granada-sala-industrial-copera-sabado-24-de-abril (listado en el grouping de Granada, con etiqueta «La Zubia»).
- Precio: 24,20 € (Enterticket `https://venta.enterticket.es/buy/?id=56359&theme=dark&color=FF0A0A`; gastos 0,00 como marcador: `fees_included: null`, `fees: null`). checked_on 2026-12-04. Coincide con laguiago (24,20).
- Fuentes consultadas: entradas.crashmusic.es, venta.enterticket.es, taquilla.com, laganzua, laguiago.com, Songkick, jacksonlive. La web de la sala (industrialcopera.janto.es) devolvió 403; no pude comprobar si vende también por Janto.
- `source`/`confirmed_by` con hosts distintos: crashmusic.es + taquilla.com (ficha de sala https://www.taquilla.com/la-zubia/industrial-copera-zubia, Enterticket, 21:00) o laguiago.com.
- Duda: la sala puede vender por Janto (no verificable). Se mantiene Crashmusic porque lista el evento exacto.

## 5. Santiago de Compostela, Sala Capitol, 2027-02-05 (reprogramado)

- Hora: 21:00. Fuente oficial: https://www.salacapitol.com/ («5 febreiro · 21:00h», «Donde nada es para tanto TOUR», +16).
- ticket_url: https://www.bringthenoise.events/evento/ginebras-santiago-de-compostela-2027/ . Es el enlace de entradas de la propia web de Sala Capitol y la página del promotor Bring The Noise. No muestra botón de compra directo ni precio (su «Entradas» lleva a https://www.bringthenoise.events/giras-y-eventos/ sin enlace para este evento). Es el mejor enlace oficial disponible; `ticket_check` podría no verificarlo.
- Reprogramación (promotor): «¡El fiestón de GINEBRAS en Santiago de Compostela ya tiene nueva fecha oficial para 2027!»; nueva fecha 5 de febrero de 2027, Sala Capitol; las entradas ya compradas siguen siendo válidas; devolución solicitable desde el correo de confirmación en 14 días (hasta el 19 de mayo). Fecha original no indicada. El texto de `notes` del plan es coherente con la fuente. La web de Capitol no menciona la reprogramación.
- Precio: no publicado por la sala ni por Bring The Noise. jacksonlive muestra «desde 25,30 €» (agregador; no se usa). Dejar `price` sin rellenar.
- Fuentes consultadas: salacapitol.com (oficial), bringthenoise.events, jacksonlive, Songkick (on sale, sin enlace), laganzua.
- `source`: laganzua o bringthenoise.events; `confirmed_by`: salacapitol.com (host distinto).
- Dudas: (a) imagen «SOLDOUT» en el cartel de la web de Capitol sin texto que lo confirme: no usar `status: sold_out`; (b) no hay URL de compra directa verificada.

## Descartados

- ticketmaster.evyy.net (afiliado en laganzua); Ticketmaster (el blog habla de «primeras fechas» pero no encontré la página de estos 5 eventos); eventworld, StubHub, Seatpick (reventa).
- Songkick, laganzua y la ficha de taquilla.com: solo como `source`/`confirmed_by`, nunca como `ticket_url`.
- Homónimos: ninguno detectado.

## Dudas abiertas para el orquestador

1. Barcelona: enlazar festival-millenni.com (enlace oficial de Razzmatazz, vende vía OneBox) o dejar `null` por no tener la URL directa de DICE.
2. Santiago: la URL de Bring The Noise no es una página de compra con precio; queda sin precio.
3. Precios: solo Razzmatazz publica «25 € + gastos»; los de Enterticket son 24,20 € con gastos incluidos solo en Sevilla.
