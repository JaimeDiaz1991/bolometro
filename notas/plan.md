# Plan BOLO-19: enlace «Cómo llegar» al recinto

## Objetivo
Cada concierto muestra un enlace externo «Cómo llegar» a un mapa, construido con recinto y ciudad (encodeURIComponent), sin innerHTML y con etiqueta accesible que avise de que abre fuera.

## Hallazgos del código
- `web/src/render.js`: `concertItem` ya usa `externalLink(url, text, className)` (rel `noopener noreferrer`, `target=_blank`) y añade `aria-label` en el enlace de Google Calendar. Es el patrón a seguir.
- `web/src/view.js` es puro (sin DOM) y `ics.js`/`share.js` albergan helpers de URL. Los datos traen `c.venue` y `c.city`.
- `calendar-render.js` también muestra ciudad y recinto del día elegido (línea 18); se valora si añadir el enlace allí (opcional, ver riesgos).
- `tests-js/english-code.test.js`: código, comentarios y nombres de tests en inglés, sin caracteres españoles (excepto `locales/` y `i18n.test.js`).

## Pasos
1. Crear `web/src/map.js` con `mapsUrl({ venue, city })`: devuelve `https://www.google.com/maps/search/?api=1&query=` + `encodeURIComponent("<venue>, <city>")`. Devuelve `null` si faltan ambos o no son cadenas con contenido tras `trim()`. Si falta solo uno, usa el otro. Comentarios en inglés.
2. Añadir a `web/src/locales/es.json` y `en.json` las claves:
   - `directions`: «Cómo llegar» / «Directions»
   - `directionsFor`: «Cómo llegar a {{venue}} ({{city}}), se abre en una pestaña nueva» / «Directions to {{venue}} ({{city}}), opens in a new tab»
   Ambos catálogos con las mismas claves (hay test de paridad en i18n.test.js; comprobarlo).
3. En `web/src/render.js` `concertItem`: si `mapsUrl(c)` no es null, y el concierto no está cancelado/aplazado (`off`) (decisión: en ese caso no se muestra, igual que las entradas), añadir `externalLink(url, t("directions"), "directions")` con `aria-label` = `t("directionsFor", {venue, city})`. Colocarlo tras el enlace de entradas y antes de las acciones de calendario. Sin innerHTML: solo `el`/`setAttribute`/textContent.
4. Estilos en `web/src/styles.css`: clase `.directions` reutilizando el estilo de `.google-calendar`/`.add-to-calendar` (añadirla a los selectores de hover, transición y estilo base, líneas ~149, 154, 168). Mantener contraste (hay `theme-contrast.test.js`) y tamaño táctil mínimo.
5. Tests nuevos (vitest):
   - `tests-js/map.test.js`: URL exacta para un caso simple; caracteres especiales (`&`, `#`, `/`, espacios, tildes, `?`) quedan codificados y no rompen la query; solo venue, solo ciudad; vacío/undefined/espacios devuelve `null`; la URL empieza por `https://`.
   - `tests-js/directions-render.test.js` (estilo de `add-to-calendar-render.test.js`): el enlace existe con `href` esperado, `rel="noopener noreferrer"`, `target="_blank"`, `aria-label` que contiene el texto «se abre en una pestaña nueva» (ES) y su equivalente en EN tras cambiar idioma; no aparece en conciertos cancelados/aplazados ni sin recinto/ciudad; un venue con `<img onerror>` se inserta como texto/atributo y no crea nodos (sin innerHTML).
6. Ejecutar `npm test` (incluye english-code, i18n, theme-contrast) y `python3 -m pytest -q`; `npm run build`.

## Tests que demuestran que funciona
`tests-js/map.test.js`, `tests-js/directions-render.test.js`, más los existentes (`i18n`, `english-code`, `render`, `theme-contrast`) sin regresiones.

## Datos de internet
No hacen falta; el investigador no interviene.

## Riesgos o dudas
- Proveedor del mapa: se elige la URL universal de Google Maps (abre la app en móvil). Alternativa OpenStreetMap; solo cambia `map.js`.
- Búsqueda por «recinto, ciudad» puede ser ambigua si el recinto se llama igual en otra ciudad; incluir la ciudad lo mitiga. No hay direcciones en los datos.
- Vista del día en `calendar-render.js`: por consistencia se podría añadir allí; si ya muestra el enlace de entradas, reutilizar el mismo helper. Decidir en implementación y cubrirlo con test si se hace.
- Tests existentes que cuenten enlaces `a` por concierto podrían romperse; revisarlos.
