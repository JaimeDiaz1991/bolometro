# Investigación BOLO-32: 2.º grupo (comprobado el 2026-12-03)

## Grupo elegido: Ginebras (`data/bands/ginebras.json`)
Cuarteto madrileño (Magüi, Sandra, Raquel, Juls), gira de salas «Donde nada es para tanto» 2027. 11 conciertos, todos posteriores a 2026-12-03 (2027-02-05 a 2027-04-24).
Estilo: `punk` principal, `pop` secundario (La Ganzúa: «punk pop»; Ticketmaster blog: «pop nacional»; Taquilla: «pop e indie»). Ambos están en el catálogo.

## Fuentes por concierto (source = La Ganzúa por concierto; el segundo host es ticket_url o confirmed_by)
| Fecha | Ciudad / sala | Segundo host |
|---|---|---|
| 2027-02-05 | Santiago, Capitol | songkick.com (concierto 43200145) |
| 2027-02-19 | Pamplona, Zentral | universe.com (ticket_url) + songkick |
| 2027-02-20 | Bilbao, Kafe Antzokia | universe.com + songkick |
| 2027-02-26 | Zaragoza, Oasis | universe.com + songkick |
| 2027-02-27 | Barcelona, Razzmatazz 1 | songkick + taquilla.com (página del artista) |
| 2027-03-04 | Madrid, La Riviera | universe.com + songkick |
| 2027-03-05 | Madrid, La Riviera | universe.com + songkick |
| 2027-03-12 | Sevilla, Pandora | songkick + taquilla.com |
| 2027-03-13 | Málaga, La Trinchera | taquilla.com (página del artista) |
| 2027-04-23 | Murcia, Mamba! | universe.com + ticketmaster.es (página del artista) |
| 2027-04-24 | La Zubia (Granada), Industrial Copera | taquilla.com (página del artista) |

Otras fuentes leídas: noticia de La Ganzúa (2026-05-05), blog de Ticketmaster.es (2026-05-05), Songkick (artista 9987319), ticketmaster.es/artist/ginebras-tickets/1404404 (solo 6 fechas, con enlaces a universe.com).

## Homónimos descartados
- Ginebra San Miguel (marca de ginebra filipina, @ginebrasanmiguelofficial en Instagram): no es música.
- Barangay Ginebra (equipo filipino de baloncesto): no es música.
- Comprobado que es el grupo correcto: Songkick lo sitúa en España (Madrid, Valencia, Alicante, Murcia, Barcelona), La Ganzúa «cuarteto madrileño de punk pop», disco «Donde nada es para tanto» (2026).
- No se hizo una búsqueda exhaustiva de otros grupos llamados «Ginebras»; no apareció ninguno.

## Itaca Band: Viña Rock 2027-04-29
Corroborado en dos hosts nuevos (distintos de laganzua.net): lahiguera.net (noticia 2026-11-29, Itaca Band en el cartel, festival 29 abr-1 may 2027) y festapp.io (también lo lista; horarios aún sin publicar). Añadido `confirmed_by` con ambos. Se mantiene la fecha 2027-04-29 como marcador del primer día del festival: NO se sabe qué día toca (el 2026 fue jueves, solo orientativo). Además se actualizó `checked_on` de ese concierto a 2026-12-03.

## Dudas
- Ninguna fuente es web/red oficial del grupo (la web oficial no se localizó; Wikidata apunta a vananarecords.com/artist/ginebras, sin leer; Instagram @ginebrasbanda aparece en búsquedas pero no se pudo leer, por eso no se pone `social`). Las dos fuentes son agenda (La Ganzúa) más ticketera/agregador (Universe, Songkick, Taquilla, Ticketmaster). La Ganzúa y los enlaces de Songkick/Ticketmaster derivan de la misma nota de prensa; independencia limitada.
- Horas: no se rellena `time`. Ticketmaster da 19:30 en Madrid y Songkick lo identifica como apertura de puertas (`doors` 19:30 en las dos fechas de Madrid). Para el resto (21:00, 21:30) no está claro si es inicio o puertas: se deja `null`. Fuentes discrepan en Madrid (21:00 La Ganzúa, 19:30 Ticketmaster/Songkick).
- Precios: no se rellena `price` (La Ganzúa 27,50/33 €, Taquilla 22-25 €, reventa mucho más alto; sin precio fiable de la página de venta).
- Granada: La Ganzúa dice «Granada»; Taquilla sitúa la sala en La Zubia (Granada). Se usa «La Zubia (Granada)».
- Málaga, Granada y Sevilla/Barcelona/Santiago no tienen enlace de venta directo localizado (`ticket_url` null); Taquilla solo da páginas de sala/artista, no de evento.
- Songkick lista solo 8 de 11 eventos en la página del artista; los de Málaga, Murcia y Granada no tienen URL de Songkick leída.
- Fechas de Paperblog (23/3 y 24/3 en Murcia/Granada) contradicen al resto (23 y 24 abril): se considera errata; prevalecen La Ganzúa, Ticketmaster y Galicia Press.
- Para el validador: se usa el campo `confirmed_by` (lista de URLs https) (soportado por `src/concerts.py`).

# Investigación BOLO-33: alta de 2 grupos reales (comprobado el 2026-12-03)

## Resultado: 2 grupos dados de alta (Talco y Lagwagon)
Los candidatos iniciales (Ska-P, Biznaga, Melenas, Bongo Botrako, Zoo) no tenían ningún concierto futuro en España localizable. Tras la decisión del orquestador se investigaron Talco y Lagwagon, que sí cumplen. No se ha inventado nada.

## Candidatos iniciales descartados
| Grupo | Fuentes consultadas | Hallazgo |
|---|---|---|
| Ska-P (ska / punk) | laganzua.net/conciertos/entradas-ska-p; songkick.com (búsqueda); concerts.hypebot.com/artist/s/10545-ska-p; eventworld.com (performer 19430); ska-p.com | La Ganzúa: «Actualmente no tenemos conciertos programados». Songkick: 0 eventos. Hypebot: sin gira 2026-2027. Eventworld: solo Mexicali (México) 2026-11-07. ska-p.com solo mostró el aviso de cookies (agenda oficial no legible). |
| Biznaga (punk / pop) | laganzua.net/conciertos/entradas-biznaga; songkick.com/artists/6348319-biznaga; concerts.hypebot.com/artist/b/4369939-biznaga | La Ganzúa: sin conciertos. Songkick: 0 eventos. Hypebot: 1 fecha, Barcelona 2026-09-17, ya pasada. |
| Melenas (reserva) | laganzua.net/conciertos/entradas-melenas | Sin conciertos programados. |
| Bongo Botrako (reserva) | laganzua.net (404); songkick.com (búsqueda); búsqueda web | Songkick: 0 eventos. |
| Zoo (reserva) | laganzua.net/conciertos/entradas-zoo | Sin conciertos. Es un grupo valenciano (no de Mallorca como decía el plan) con gira de despedida anunciada en 2024. |

## Talco (`data/bands/talco.json`): punk principal, ska secundario
Estilo: La Ganzúa «Punk Rock, Ska Punk». Songkick lo agrupa con The Busters, Lagwagon y Street Dogs. Origen: no lo dicen las fuentes leídas (conocimiento general: Verona, Italia; sin verificar en fuente). Gira española 2027 (disco «Freek», según una noticia de La Ganzúa sobre un acústico en Madrid el 2026-12-01).
Fuentes por concierto (source = La Ganzúa; confirmed_by = Songkick, hosts distintos):
| Fecha | Ciudad / sala | source | confirmed_by |
|---|---|---|---|
| 2027-02-27 | Madrid, La Riviera | laganzua.net/conciertos/talco-madrid-1017179 | songkick.com/concerts/43211481-talco-at-la-riviera |
| 2027-03-12 | Santiago de Compostela, Sala Capitol | laganzua.net/conciertos/talco-santiago-de-compostela-1017178 | songkick.com/es/concerts/43211484-talco-at-sala-capitol |
| 2027-04-22 | Zaragoza, Teatro de las Esquinas | laganzua.net/conciertos/talco-zaragoza-1017181 | detour.songkick.com/concerts/43211490-talco-at-teatro-de-las-esquinas |
| 2027-04-23 | Barcelona, Sala Razzmatazz 1 | laganzua.net/conciertos/talco-barcelona-1017182 | songkick.com/concerts/43211494-talco-at-razzmatazz |

Descartados por falta de segundo host: Bilbao Sala Santana 27 (2027-03-13, solo La Ganzúa 1017180), Villava Sala Totem (2027-04-24, solo La Ganzúa 1017183; la página Songkick de Zaragoza lo menciona pero no se obtuvo su URL de evento). Bilbao Nave 9 (2026-12-03) no es posterior a hoy. Madrid 2026-12-01 y Barcelona 2026-11-29 ya pasaron.
Homónimos: «Talco» es también mineral y marca de polvos; en música, Songkick/La Ganzúa devuelven la banda de ska punk. No se encontró otro artista homónimo con gira española. El Songkick artista 118305 lista conciertos en Alemania, Austria y Chequia y los festivales españoles, coherente con la banda de ska punk. Baja certeza sobre el origen (no leído).

## Lagwagon (`data/bands/lagwagon.json`): punk
Banda de punk melódico (EE. UU., California; conocimiento general, sin verificar en fuente leída). La Ganzúa/Songkick la relacionan con Talco. Gira española de febrero de 2027.
Fuentes: dodmagazine.es/conciertos-lagwagon (noticia del 2026-09-17, `source` de todas las fechas, una URL para las 4) + una página por concierto en conciertos.club (`confirmed_by`):
| Fecha | Ciudad / sala | confirmed_by (conciertos.club) |
|---|---|---|
| 2027-02-16 | Vitoria-Gasteiz, Jimmy Jazz | /alava-vitoria-gasteiz/conciertos/127627-lagwagon |
| 2027-02-17 | Santiago de Compostela, Capitol | /a-coruna/conciertos/127626-lagwagon (también eventworld.com, reventa) |
| 2027-02-20 | Madrid, LAB | /madrid/conciertos/127625-lagwagon |
| 2027-02-21 | Barcelona, Paral·lel 62 | /barcelona/conciertos/127624-lagwagon |
Homónimos: no se detectó ninguno; se comprueba por el contexto (punk, gira europea con Lisboa 2027-02-19, no incluida por ser Portugal).

## Dudas
- La Ganzúa y Songkick pueden compartir origen (notas de prensa/ticketeras); independencia de hosts cumplida, de fondo limitada. No se leyó ninguna web oficial ni ticketera primaria (hfmncrew.cat para Lagwagon; Ticketmaster/Entradas.com para Talco), por eso `ticket_url` es null en todos.
- Lagwagon: la fecha de Barcelona solo sale en DOD Magazine y conciertos.club, no en Songkick/Bandsintown; Tomaticket mencionaba fechas 23-24 feb sin ciudad (no usadas). Una única noticia de dodmagazine sirve de `source` a las 4 fechas (host dodmagazine.es) y conciertos.club de segundo host.
- Horas: `time` y `doors` a null. Songkick da puertas 19:00 en Zaragoza y Barcelona y La Ganzúa 20:30-21:00 en otras; no se rellena (la hora vendría de una URL de `confirmed_by`).
- Zaragoza: una página de La Ganzúa mencionó «Teatro Buero Vallejo»; las demás, Teatro de las Esquinas (también Songkick). Se usa Teatro de las Esquinas.
- Precios no rellenados (Talco desde 25-30 €; reventa de 135 € no fiable).
- Lagwagon sin `styles.secondary` (lista vacía). No se propone ningún estilo nuevo.
- Relacionados: Talco (punk + ska) relaciona con Ginebras y Lagwagon (primary punk) y con Itaca Band (ska secundario). Ska-P y Biznaga podrían reintentarse si anuncian fechas.

# Investigación BOLO-38: ticket_url y price en ginebras, lagwagon y talco (comprobado el 2026-12-03)

## Resultado
Se añadieron 8 `ticket_url` (4 Lagwagon, 4 Talco), todos de la ticketera del promotor (tickets.hfmncrew.com, fichas por concierto, resueltas desde los enlaces bit.ly de la web de la gira). No se ha añadido ningún `price`: ninguna página de venta legible muestra el precio anticipado. Ginebras: sin cambios.

## Fuentes consultadas
- Universe (6 fichas de Ginebras: Pamplona, Bilbao, Zaragoza, Madrid x2, Murcia): app de una sola página, el contenido leído solo trae el título genérico «Sell Tickets… Universe». No se pudo leer el precio. Los `ticket_url` ya existían (los enlaces salen de ticketmaster.es/artist/ginebras-tickets/1404404, con `?ref=ticketmaster`, parámetro que no se guarda).
- ticketmaster.es artista Ginebras: lista 6 fechas, sin precios.
- taquilla.com/entradas/ginebras: «desde» Barcelona 25 € (DiceFM), Sevilla 22 €, Málaga 22 €, La Zubia 22 € (Enterticket). Los botones de compra no exponen la URL del evento; solo páginas de sala. No se usa como `price` porque no hay `ticket_url` de esos conciertos y es un agregador, no la página de venta.
- laganzua.net (entradas-ginebras, entradas-talco): precios 27,50 (Pamplona, Bilbao, Zaragoza, Murcia), 33 (Madrid), 0.00 en las demás de Ginebras; Talco 30 Madrid y 25 resto. La Ganzúa no vende entradas y su precio no es de la página de venta: no se usa.
- hfmncrew.cat/es/agenda/lagwagon/ y talco-punkchanka.com: enlaces de compra por fecha (bit.ly a tickets.hfmncrew.com). Las fichas de Talco x4 y Lagwagon x4 (Gasteiz, Santiago, Madrid, Barcelona) no muestran precios ni gastos antes de pulsar «Comprar entradas».
- songkick Talco Madrid: «desde 30,00 €», sin vendedor ni URL de compra.
- conciertos.club (Lagwagon Madrid): sin precio ni enlace de compra.
- tomaticket.es (403), búsquedas de Dice/Enterticket: sin ficha por concierto.

## Tabla
| Concierto | ticket_url | price | Notas |
|---|---|---|---|
| Lagwagon Vitoria 2027-02-16 | hfmncrew item=62957 | null | ficha sin precio |
| Lagwagon Santiago 2027-02-17 | hfmncrew item=62958 | null | ficha sin precio |
| Lagwagon Madrid 2027-02-20 | hfmncrew item=62959 | null | ficha sin precio |
| Lagwagon Barcelona 2027-02-21 | hfmncrew item=62960 | null | ficha sin precio |
| Talco Madrid 2027-02-27 | hfmncrew item=58981 | null | la ficha muestra «precio taquilla 30 €» (puede ser el precio de venta; sin precio anticipado ni gastos) y coincide con Songkick/La Ganzúa «30»; no se pone `price` por no ser claro que sea el anticipado |
| Talco Santiago 2027-03-12 | hfmncrew item=61330 | null | ficha sin precio; puertas 20:00 y inicio 21:00 (no volcado, `time`/`doors` intactos) |
| Talco Zaragoza 2027-04-22 | hfmncrew item=61334 | null | ficha sin precio |
| Talco Barcelona 2027-04-23 | hfmncrew item=61332 | null | ficha sin precio |
| Ginebras (11) | sin cambios (6 de Universe ya estaban; Santiago, Barcelona, Sevilla, Málaga y Granada siguen null) | null | Barcelona vende vía DICE; Sevilla, Málaga y Granada vía Enterticket; sin URL de ficha localizada |

## Dudas
- Los enlaces a tickets.hfmncrew.com son del mismo host entre sí; no cuentan como segunda fuente (las 2 fuentes siguen siendo `source` + `confirmed_by`).
- Pendiente para quien pueda ejecutar JS: leer el precio tras «Comprar entradas» en hfmncrew y en Universe, y localizar las fichas de DICE y Enterticket.
- Horas disponibles sin volcar (no se tocan otros campos): Talco Santiago 20:00/21:00, Ginebras Murcia 21:00 y Pamplona 21:00 (Ticketmaster), etc.

# Investigación BOLO-62: hora, precio y entradas (comprobado el 2026-12-04)

Estado del repo al empezar: Ginebras, Lagwagon y Talco ya llevaban `ticket_url` y `price` (BOLO-38 y posteriores; los 5 enlaces «null» de Ginebras ya estaban resueltos). Este pase solo ha añadido lo publicado en venta/sala oficial. Limitación de la herramienta: solo lectura web con resumen; Universe, Dice y Enterticket se renderizan en cliente y no se pudieron leer. No se ejecutó `python3 -m pytest -q` (el agente no dispone de shell): debe correrlo el orquestador.

## Inventario antes / después (conciertos futuros de los 10 grupos revisados)
Hora (`time`): recuento de lo revisado, antes: Ginebras 5/11, Lagwagon 0/4, Talco 0/4, Itaca 8/9, resto de grupos no tocados. Después: Talco 2/4 (Santiago y Barcelona), el resto igual.
Entradas (`ticket_url`): antes Itaca 8/9; después 9/9 (Viña Rock). Ginebras 11/11, Lagwagon 4/4 y Talco 4/4 sin cambios.
Precio: sin cambios (Ginebras 11/11, Lagwagon 4/4, Talco 4/4, Itaca 8/9: Viña Rock sin precio por día).
Sin `ticket_url` y sin nada que añadir (no oficial localizado): Celtas Cortos x2 (Barcelona, Tarragona), Estrella Morente Granada, Kase.O Zaragoza/Madrid/Granada, Meute x2, SFDK Madrid, The Next Movement Barcelona (fuera del foco; no investigados en este pase).

## Datos añadidos
| Concierto | Dato | Fuente (comprobada 2026-12-04) |
|---|---|---|
| Talco Barcelona 2027-04-23 | `time` 21:00, `doors` 19:00; `source` pasa a la web de la sala y La Ganzúa a `confirmed_by`; precio ya coincidía (25 € + gastos) | https://www.salarazzmatazz.com/agenda/23-04-2027-talco/ («Inicio 21:00 H», «Apertura de puertas 19:00 H», «25€ + gastos») |
| Talco Santiago 2027-03-12 | `time` 21:00, `doors` 20:00 | `ticket_url` hfmncrew item=61330 («Inicio: 21:00 h.», «Apertura Puertas: 20:00 h.») |
| Itaca Band Viña Rock 2027-04-29 | `ticket_url` = venta oficial del festival (Enterticket, enlazada desde vina-rock.com, sin parámetros de seguimiento) | https://www.vina-rock.com/ («Comprar», abono desde 34,99 €) |

## Pendiente y motivo
- Ginebras Santiago (21:00 ya en datos; Capitol y Bring The Noise no publican puertas ni precio; la venta reabre con entradas anteriores válidas). Barcelona (21:00/19:30 ya; precio 25 € de Razzmatazz). Sevilla, Málaga y La Zubia: ya con `ticket_url` Crashmusic y precio Enterticket; sin cambios. Pamplona, Bilbao, Zaragoza, Madrid x2, Murcia: `time` null; Universe no es legible sin JS y las salas no publican (Kafe Antzokia sin ficha aún; Riviera no accesible). La Ganzúa da 21:00 en Pamplona y 19:30 Madrid, pero no es fuente oficial, así que no se vuelca.
- Lagwagon x4: fichas hfmncrew «Inicio: (hora por confirmar)» sin puertas ni precio. conciertos.club da 21:00 en Barcelona (agregador, no se usa).
- Talco Madrid y Zaragoza: hfmncrew «hora por confirmar». Songkick/La Ganzúa dan 21:00 y puertas 19:00 (no oficial, no se usa). Madrid muestra «Precio Taquilla: 30 €» (ya registrado como `door_min`).
- Itaca Viña Rock: sin `time` (horarios no publicados; día de actuación sin confirmar) ni `price` (solo abono de 3 días, «desde 34,99 €» en la web; La Ganzúa decía 30 € en una oferta de 30 horas; no es precio por concierto). Duda: el `ticket_url` es un abono, no una entrada por concierto.
- Dudas de verificación: el enlace Enterticket de Viña Rock lo leyó el resumen del extractor de vina-rock.com; conviene abrirlo en navegador. Las fichas hfmncrew pintan el precio en cliente (README): sin cambios.
