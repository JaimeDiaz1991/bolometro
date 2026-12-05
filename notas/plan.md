# Plan BOLO-76: pasar favoritos entre dispositivos

## Objetivo
Permitir llevar los favoritos a otro dispositivo sin cuenta ni servidor: enlace compartible `/favorites?g=a,b` que ofrece importar la lista, y exportar/importar un archivo JSON, todo en el cliente.

## Alcance recomendado
- DENTRO: (1) enlace compartible con importación confirmada; (2) copiar enlace; (3) exportar e importar archivo JSON (copia de seguridad).
- FUERA, QR (opción 2): un QR sin dependencia exige escribir un codificador propio (Reed-Solomon, máscaras, versiones), unas 300 líneas y difícil de verificar sin lector real. Con el enlace copiable, el móvil ya recibe la lista por AirDrop, mensajería o correo. Se propone ticket aparte; si se hace, que sea un módulo propio `web/src/qr.js` que pinte SVG con `createElementNS` (sin style inline por la CSP) o una librería pequeña revisada.
- FUERA, sincronización con código de 6 palabras en KV/D1 (opción 3): rompe la política actual de «solo cliente, sin login, sin datos en servidor» (`docs/favoritos-decisiones.md`, BOLO-40, pendiente de validación legal/privacidad). Un código de 6 palabras es un secreto al portador, lo que exige limitar peticiones, caducidad, borrado y política de privacidad, y aparece un dato de usuario persistente. Además la analítica de BOLO-47 es opt-in y anónima. Requiere decisión de producto y legal antes de diseñarlo.

## Diseño
- El enlace lleva solo slugs públicos de grupos (nada personal). Formato `?g=slug1,slug2` (coma, tope `MAX_FAVORITES` = 200). Sin cambios en el Worker: `/favorites` ya se sirve con `run_worker_first`, es `noindex` y está fuera del sitemap. Revisar que el router y `head.js` conserven el query string.
- Funciones puras nuevas en `web/src/favorites-share.js`:
  - `parseShareParam(search)` devuelve slugs únicos y válidos (mismo patrón `^[a-z0-9-]+$`), con tope; ignora basura.
  - `buildShareUrl(slugs, origin)` devuelve `${origin}/favorites?g=...` (usar `SITE_ORIGIN` de `web/src/site.js` o `location.origin`; respetar el prefijo `/en` con `localHref`).
  - `exportJson(slugs)` devuelve `{ v: 1, slugs }` (mismo formato que localStorage) y `parseImport(text)` reutiliza `parseStored` (exportarlo ya está hecho).
  - `mergeFavorites(current, incoming)` devuelve la unión sin duplicados con tope 200 y `{ added, skipped }`.
- `favorites.js`: añadir `addMany(slugs)` (una sola escritura y un solo `notify`, respeta el tope) y `replaceAll(slugs)` si hace falta. No cambiar la clave ni el formato (`v1`).
- Importación nunca silenciosa: al abrir `/favorites?g=...` se muestra un aviso en la página (no toast que desaparece), con texto «Te han compartido N grupos» y botones «Añadir a mis favoritos» y «Descartar». Solo se aplican slugs que existan en `/api/bands` (los desconocidos se descartan y se avisa). Tras aplicar o descartar, `history.replaceState` quita `?g=` de la URL. No se guarda nada sin pulsar el botón.
- Vista `web/src/favorites-view.js`: bloque «Compartir y copia de seguridad» con botones «Copiar enlace» (usa `navigator.clipboard`, con respaldo a un `<input readonly>` seleccionable), «Descargar copia (JSON)» (`Blob` + `a[download]`, sin inline) y «Importar copia» (`<input type=file accept=application/json>`, límite 10 KB, lee con `File.text()`). Con 0 favoritos se ocultan copiar y descargar. Resultado comunicado con `showToast`/`showError` y región `role=status`.
- i18n: claves nuevas en `web/src/locales/es.json` y `en.json` (mismo conjunto en ambos). Actualizar `favoritesStorageNote` o añadir una frase que apunte a la copia.
- Analítica: no añadir eventos con slug. Si se cuenta, solo eventos locales sin slug (`favorites_share`, `favorites_import`) añadidos a la lista de `analytics.js` y a la validación de `worker/metrics.js` solo si ya hay patrón; si implica tocar el Worker, omitirlo.
- CSP: nada inline; estilos en el CSS existente (`web/src/*.css` que use `.favorites-note`). Vigila `tests-js/no-unsafe-dom.test.js`. Usar `textContent`/`el()`, nunca `innerHTML`. `blob:` solo se usa para descarga, no para scripts ni imágenes.
- Accesibilidad: botones con nombre visible, aviso de importación con `role=status`, foco al aviso al llegar con `?g=`; contraste según tema claro/oscuro.

## Pasos
1. Crear `web/src/favorites-share.js` con las funciones puras y tests (sin DOM).
2. Añadir `addMany` a `favorites.js` y tests.
3. Verificar que router/`head.js`/`app.js` conservan `?g=` en `/favorites` (y `/en/favorites`) y que `localHref` lo mantiene.
4. Aviso de importación en `favorites-view.js` + cableado en `app.js` (`renderFavoritesRoute`: validar contra `bands`, aplicar/descartar, limpiar la URL).
5. Bloque de compartir/exportar/importar en la vista, con claves en `es.json` y `en.json`.
6. Estilos mínimos en el CSS existente.
7. Documentar en `docs/favoritos-decisiones.md` (qué se comparte: solo slugs públicos), nota en `CLAUDE.md` (línea de BOLO-76) y mención de que QR y sincronización quedan fuera con su motivo.
8. `npm run check` (lint, tipos, tests, build) y `python3 -m pytest -q`.

## Tests (vitest, happy-dom)
- `tests-js/favorites-share.test.js`: `parseShareParam` (válidos, duplicados, mayúsculas/`<script>`/vacíos, más de 200, parámetro ausente); `buildShareUrl` ES y EN; ida y vuelta build->parse; `parseImport` con JSON roto, versión distinta, slugs inválidos; `mergeFavorites` (tope, duplicados).
- `tests-js/favorites.test.js` (ampliar): `addMany` guarda una vez, notifica una vez, respeta el tope, `status()` «error» si el almacenamiento falla.
- `tests-js/favorites-import.test.js`: con `?g=a,b` aparece el aviso y NO se guarda nada hasta pulsar «Añadir»; «Descartar» no guarda y limpia la URL; slugs que no existen en la API se descartan con aviso; fusiona con los existentes; con `/en`, textos en inglés.
- Archivo importado: JSON válido añade, JSON inválido muestra error y no modifica; archivo mayor del límite se rechaza.
- Copiar enlace: usa `navigator.clipboard` simulado y el respaldo si falla.
- Ampliar `tests-js/favorites-a11y.test.js` (axe) con el aviso y el bloque nuevos; `no-unsafe-dom` debe seguir en verde.

## Criterios de aceptación
1. Con favoritos, «Copiar enlace» da `https://…/favorites?g=a,b` con exactamente tus slugs; abrirlo en otro navegador ofrece importarlos.
2. Abrir un enlace con `?g=` no modifica localStorage hasta confirmar; tras confirmar o descartar la URL queda en `/favorites`.
3. Parámetros malformados o maliciosos se ignoran sin errores ni HTML inyectado; máximo 200.
4. Se pueden descargar e importar los favoritos como JSON; el archivo roto no estropea la lista.
5. Sin dependencias nuevas, sin cambios en el Worker ni en `data/`, sin datos personales en repo ni en el enlace; CSP sin inline.
6. Textos ES y EN; axe sin violaciones; `npm run check` y pytest en verde.

## Datos reales
No hacen falta; no interviene el investigador.

## Riesgos y dudas
- Enlaces a grupos que luego se retiran: se filtran contra `/api/bands`.
- Fusionar vs. reemplazar: se elige fusionar (no destructivo).
- `navigator.clipboard` requiere contexto seguro y gesto del usuario; hay respaldo.
- La descarga por Blob en iOS Safari puede abrir el archivo en una pestaña; aceptable y se documenta.
- Si se quiere QR o sincronización, abrir tickets aparte (esta última necesita revisión legal/privacidad, relacionado con BOLO-46/BOLO-40).
- No se puede verificar en navegador real (pendiente `npm run test:e2e`); valorar un test e2e Playwright sencillo del flujo del enlace.
