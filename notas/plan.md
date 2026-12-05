# Plan BOLO-74: Conciertos cerca de mí (radio en km) y mapa SVG

## Objetivo
Permitir filtrar la agenda por radio (25/50/100 km) desde una ciudad elegida o la geolocalización opcional, y ver los conciertos en un mapa SVG propio con pines por sala agrupados por ciudad. Todo el cálculo se hace en el cliente y la ubicación nunca se guarda ni se envía.

## Decisiones
- Sin tiles ni librerías de mapas (CSP y privacidad): SVG propio con proyección equirrectangular simple de la Península (+ Baleares/Canarias fuera del recuadro, ver riesgos), sin contorno detallado (silueta simplificada opcional como un único `<path>` estático en el módulo JS, creado con `createElementNS`; nada inline).
- Coordenadas en `data/venues-coords.json` (fichero único, no por grupo). Clave de ciudad = `area ?? city` NO; se usa `city` tal cual aparece en los conciertos (los municipios del área tienen su propia entrada, así el radio resuelve el problema de BOLO-58). Sala opcional con coordenadas propias; si falta la sala, se usa la de la ciudad.
- Formato:
  ```json
  { "updated_on": "2026-12-05",
    "cities": [ { "city": "Zaragoza", "lat": 41.6488, "lon": -0.8891, "source": "https://www.ine.es/..." } ],
    "venues": [ { "city": "Zaragoza", "venue": "Sala López", "lat": 41.65, "lon": -0.88, "source": "https://..." } ] }
  ```
  `source` https obligatorio (coordenadas aproximadas de ciudad, de Wikipedia/Wikidata/INE; el investigador no inventa: sala sin fuente = no se pone, cae a la ciudad). Redondeo a 4 decimales. `lat` en [27, 44], `lon` en [-19, 5] (España incl. Canarias), números JSON.
- Autónomo sin internet fiable: el investigador rellena las ciudades de `data/bands/*.json` con coordenadas de conocimiento general (centro del municipio, precisión ~1 km, suficiente para radios de 25+ km) y marca en `notas/investigacion.md` cuáles quedan por verificar. Las salas se dejan vacías en el MVP salvo las verificables.
- Cobertura: un concierto sin coordenadas (ciudad ausente del fichero) no aparece con el filtro de radio activo ni en el mapa, pero sí en el listado normal; un test sobre los datos reales exige que todas las ciudades de `data/bands/` estén en `cities`.
- Privacidad: `navigator.geolocation.getCurrentPosition` solo tras pulsar el botón; la posición vive en memoria (variable del módulo), nunca en localStorage, URL, analítica ni Worker. En la URL va solo `?near=<ciudad>&r=50` (ciudad elegida, compartible); con geolocalización no se escribe nada en la URL. Se permite también `Permissions-Policy: geolocation=(self)` si `security-headers.js` hoy lo bloquea (comprobar).
- Datos al cliente: el Worker añade `lat`/`lon` (o `null`) a cada concierto de `/api/concerts` en `worker/repository.js`/`concerts.js` uniendo por (city, venue) y, si no, por city; sin endpoint nuevo. Documentar en `docs/openapi.yaml` y `data/README.md`. `worker/data-index.generated.js` incorpora el fichero vía `scripts/build-data-index.mjs`.

## Pasos
1. Python: `src/venues.py` (modelo, `validate_venues_coords`, comprobación de que cada `city` de los conciertos tiene entrada) y tests `tests/test_venues_coords.py` (rangos, source https, duplicados, ciudad sin coords, redondeo, claves en inglés).
2. Datos: `data/venues-coords.json` con todas las ciudades de `data/bands/*.json` (ver lista con grep de `"city"`), cada una con `source`. Documentar el formato en `data/README.md`.
3. JS paridad: `worker/venues-coords.js` (validación espejo) + `build-data-index.mjs` lo incluye; test de paridad con Python (mismos casos, como el de `status`).
4. Worker: `lat`/`lon` en `/api/concerts` y `/api/concerts/:slug` (null si no hay); ETag/cache siguen igual; actualizar OpenAPI y tests `tests-js/worker-api.test.js`.
5. Cliente puro `web/src/nearby.js`: `haversineKm(a, b)`, `withinRadius(concerts, origin, km)`, `RADIUS_OPTIONS = [25, 50, 100]`, `cityOrigin(concerts, city)` (coords de la ciudad elegida), `readNear(search)`/`writeNear` (validan radio y ciudad contra las opciones, ignoran lo inválido como BOLO-57). Tests `tests-js/nearby.test.js` (distancias conocidas Madrid-Toledo ~71 km, límites 25/50/100 inclusivos, concierto sin coords excluido, radio inválido -> por defecto 50).
6. UI del filtro en la agenda: botón «Cerca de mí» (geolocalización; gestiona denegado/no soportado/timeout con mensaje `role="status"`), selector de ciudad de origen y `select` de radio con etiquetas accesibles; integrar en `filters.js` (`filterConcerts` acepta `near`) y en el aviso de «Grupos» (`bandsWithConcerts` ya cubre filtros: tratar `near` como filtro activo, BOLO-59). Textos en `web/src/locales/{es,en}.json`, sin innerHTML ni inline. Tests de DOM con happy-dom (geolocation simulada: éxito, denegado, ausente) y que `localStorage`/`fetch` no reciben la posición.
7. Vista de mapa `web/src/concert-map.js`: conmutador «Lista | Mapa» (botones con `aria-pressed`, no pestañas), SVG con `role="img"` + `<title>`, proyección pura (`project(lat, lon, bbox)`), un pin por sala (círculo + `<a>`/botón focable) agrupados por ciudad con contador cuando se solapan (clúster por ciudad = un marcador por ciudad con nº de conciertos y panel de salas al activarlo), círculo del radio cuando hay origen. Alternativa textual: la lista sigue siendo la fuente accesible; al seleccionar una ciudad en el mapa se filtra el listado (como el día del calendario, sin ir a la URL). Estilos en CSS externo con soporte de tema claro/oscuro y contraste (`theme-contrast.test.js`). `?view=map` en la URL.
8. Accesibilidad e i18n: nombres accesibles que empiezan por el texto visible, foco visible, teclado completo; añadir axe en `tests-js/` para el mapa y la barra de filtros; actualizar `docs/accesibilidad-revision-manual.md` con una línea.
9. Documentación: sección en `CLAUDE.md` (BOLO-74), `data/README.md`, `docs/analitica-favoritos.md` NO cambia (no hay analítica nueva; confirmar que no se envía evento con la ubicación), `docs/seguridad-front.md` si se toca Permissions-Policy.
10. `npm run check` y `python3 -m pytest -q` en verde.

## Tests que lo demuestran
- Python: `tests/test_venues_coords.py` (formato, rangos, https, cobertura de ciudades reales).
- JS: `tests-js/venues-coords.test.js` (paridad y validación), `nearby.test.js` (haversine, radios, URL), `nearby-ui.test.js` (geolocalización con éxito/denegado/ausente, privacidad), `concert-map.test.js` (proyección, agrupado por ciudad, teclado, axe), ampliación de `worker-api.test.js` (`lat`/`lon`), `no-unsafe-dom.test.js` y `check-csp-dist` siguen en verde.

## Datos para el investigador
Fichero `data/venues-coords.json` (formato arriba). Lista: todas las `city` distintas de `data/bands/*.json` (y su `area` si procede) con lat/lon al centro del municipio y `source` https (Wikipedia/Wikidata/INE o similar). Sin internet fiable: usar conocimiento general, redondear a 4 decimales, listar en `notas/investigacion.md` qué entradas no se pudieron contrastar; no inventar coordenadas de salas (si no hay fuente, se omite la sala). Se pide un contorno simplificado de España para el SVG solo si hay fuente libre; si no, el mapa pinta solo ejes/cuadrícula y pines.

## Riesgos y dudas
- Coordenadas sin contrastar con fuente online: precisión de municipio, suficiente para 25 km, pero cada entrada lleva `source` y revisión pendiente.
- Canarias y Baleares: un bbox único deja la Península diminuta; MVP: bbox ajustado a los puntos presentes y recuadros aparte para Canarias solo si hay conciertos.
- Mapa SVG sin contorno es poco legible; el contorno propio requiere una fuente libre (Natural Earth, dominio público). Si no hay, MVP sin contorno y con etiquetas de ciudad.
- Geolocalización puede estar bloqueada por `Permissions-Policy` en `worker/security-headers.js`: verificar.
- `city` varía en formato («Mislata (Valencia)»): la clave de coordenadas debe coincidir exacta con `city`; test de cobertura.
- Alcance: sin geocodificación automática, sin buscador de direcciones, sin tiles, sin guardar la última ubicación. Conmutador lista/mapa y verificación en navegador real quedan pendientes de `npm run test:e2e`.
