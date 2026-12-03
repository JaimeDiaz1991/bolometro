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
