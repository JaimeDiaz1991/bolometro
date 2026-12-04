# Investigación BOLO-61 (alta de grupos), comprobado el 2026-12-04

## Grupos creados
- kase-o (hip-hop): 4 conciertos (Valencia 2027-02-06, Zaragoza 02-20, Madrid 02-27, Granada 04-24).
- sfdk (hip-hop, secundario reggae): 1 concierto (Madrid 2027-05-22).
- meute (electronica): 2 conciertos (Barcelona 2027-04-20, Madrid 04-21).
- the-next-movement (funk): 1 concierto (Barcelona 2027-04-08).

## Fuentes
- La Ganzúa (laganzua.net): `source` de todos los conciertos.
- Confirmación (host distinto): taquilla.com (Kase.O, página de artista), zaragozala.com (Kase.O Zaragoza), roigarena.com (enlace de entradas de Valencia), donporque.com (SFDK), koobit.com y songkick.com (Meute), jamboreejazz.com (The Next Movement).

## Homónimos y descartes
- Kase.O: es Javier Ibarra, rapero de Zaragoza (Violadores del Verso). Sin homónimo detectado.
- SFDK: dúo de Sevilla (Zatu y Acción Sánchez). Sin homónimo detectado.
- Meute: banda de techno con instrumentos acústicos de Hamburgo (11 miembros). Descartados los resultados de «Meute» ajenos al grupo (agregadores de reventa).
- The Next Movement: trío suizo de funk (disco «Karma Dojo»). Sin otras fichas confundibles.
- Descartado: «Daft Funk Live» (tributo a Daft Punk, no es Daft Punk) y Jamiroquai (sin fechas en España en 2027).

## Dudas
- Horas: Kase.O Madrid, La Ganzúa dice 21:00 y Taquilla 20:30; Meute Madrid, La Ganzúa y Koobit dicen 20:00 de inicio y Songkick dice puertas 20:00. Se deja `time` y `doors` a `null` donde hay conflicto.
- Precios: no se rellena `price` (discrepan entre agregadores).
- `ticket_url`: solo Valencia (Roig Arena) tiene enlace directo; el resto de agregadores no da URL de compra directa verificable (enlaces de afiliados descartados), así que `null`.
- The Next Movement: Jamboree indica estado agotado (General 24 EUR), pero solo lo dice una página y el extractor no es fiable; no se marca `status: sold_out`. Revisar a mano.
- Kase.O Barcelona 29 ene (agotado) y 30 ene, A Coruña, Bilbao, Valladolid, Murcia: no incluidos por no contrastar con dos fuentes claras o estar agotados.
- SFDK: solo Madrid tiene 2 fuentes; Sevilla, Barcelona, Zaragoza, Málaga aparecen solo en un artículo, y Córdoba/Albacete solo en La Ganzúa.
- Estilo propuesto (no existe en `data/styles.json`): `soul` (The Next Movement se describe como funk, soul y groove) y `house`/`techno` para Meute. No se han creado.
