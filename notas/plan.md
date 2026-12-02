# Plan BOLO-4: código en inglés + i18n estándar de la interfaz

## Objetivo
Dejar todo el código (identificadores, comentarios, docstrings, mensajes de error, nombres de tests y archivos) en inglés y traducir la interfaz con i18next (catálogos JSON es/en, ES por defecto, selector de idioma accesible), sin duplicar código por idioma.

## Decisiones
- Librería: `i18next` (estándar, sin framework). Versión fijada exacta en `package.json` (como el resto). Sin plugin de detección: la detección es 10 líneas propias y testeables (localStorage `bolometro.lang` -> `navigator.language` -> `es`), solo se aceptan `es` y `en`.
- Catálogos: `web/src/locales/es.json` y `web/src/locales/en.json`, mismas claves (en inglés, camelCase). Se importan como JSON (Vite) y se inicializa i18next de forma síncrona (`initImmediate: false`), así `t()` funciona sin await y los tests no cambian de estructura.
- Interpolación `{{date}}` de i18next (sustituye al `{date}` casero). Plurales: se usa el mecanismo de i18next (`_one/_other`) para el nuevo `concertCount` (resumen "N conciertos", también leído por el lector de pantalla); así queda cubierto y probado.
- Fechas: `Intl.DateTimeFormat(i18n.language)` (ya existe `formatDate(iso, locale)`); `view.toViewModel(data, locale)` recibe el idioma activo.
- Textos de datos (`data/*.json`: ciudad, recinto, nombre del artista, URLs) NO se traducen. La API del Worker no cambia (JSON neutro). El orden de ciudades del Worker sigue con `localeCompare(..., "es")` (son ciudades españolas); se documenta en un comentario en inglés.
- HTML estático: atributos `data-i18n="clave"` (texto) y `data-i18n-attr`/`data-i18n="[attr]clave"` no hacen falta; se usa solo `data-i18n` para `<title>`, `<h1>` (marca `Bolómetro` queda en un `<span class="brand">` sin traducir; el resto del h1 con `{{artist}}` interpolado desde `data.artist` o fijo) y etiqueta del selector. `applyStaticTranslations(root)` recorre `[data-i18n]` con `textContent` (nada de innerHTML) y actualiza `document.title` y `document.documentElement.lang`.
- `<noscript>`: sin JS no hay i18n; se deja el mensaje en ambos idiomas ("... / This page needs JavaScript ...") en el HTML estático.
- Selector: `<select id="lang-select">` con `<label for>` visible/traducido, opciones con el nombre del idioma en su propio idioma (`Español`, `English`, con atributo `lang` propio). Al cambiar: `i18n.changeLanguage`, persiste en localStorage, reaplica textos estáticos y vuelve a pintar el listado (sin nueva petición: se guarda el último dato recibido).
- Renombrado de archivos: `scripts/publicar.sh` es alias por compatibilidad documentado en CLAUDE.md; se mantiene (excepción justificada). `tests/` y `tests-js/` ya están en inglés. Revisar nombres de archivos restantes en español: ninguno en código; los de `notas/` y `.claude/agents/` no son código y se dejan.

## Pasos (cada uno verificable con `python3 -m pytest -q` y `npm test`)
1. Dependencia: `npm i -E i18next`; confirmar que `npm run build` sigue verde.
2. Crear `web/src/locales/es.json` y `en.json` (claves actuales: loading, error, retry, noConcerts, tickets, sources, updated, + pageTitle, heading, language, concertCount_one/_other).
3. Reescribir `web/src/messages.js` -> `web/src/i18n.js`: `initI18n({ storage, navigatorLanguage })`, `detectLanguage()`, `setLanguage(lang)`, `t` reexportado, `SUPPORTED = ["es","en"]`, `applyStaticTranslations(root = document)`. Fallback `es`; clave desconocida devuelve la clave.
4. `render.js`: seguir usando `t()`; añadir `concertCount` en el listado. `view.js`/`format.js`: pasar `locale` activo (sin valor por defecto "es" oculto salvo en `formatDate` por compatibilidad).
5. `app.js`/`main.js`: init i18n antes de cargar, `applyStaticTranslations`, montar el selector (`language-switcher.js`), re-render al cambiar idioma con los últimos datos cacheados; comportamiento de foco/aria-busy intacto.
6. `web/index.html`: `lang="es"` inicial, `data-i18n` en title/h1/etiqueta, `<select>` accesible, noscript bilingüe; actualizar estilos mínimos del selector en `styles.css`.
7. Traducir a inglés lo que quede en español en código: comentarios y docstrings de `web/src/*`, `worker/*`, `src/concerts.py` (mensajes de `ValueError` pasan a inglés: "Concert {position}: missing required field ...") y los `it("...")`/`describe` de `tests-js/*` y `tests/*`; ajustar los tests de Python que comparen mensajes. `vite.config.js`, `vitest.config.js`, `wrangler.jsonc`, `scripts/*.sh`, `.github/workflows/*` (comentarios) también.
8. Documentación: README y `data/README.md` mantienen español de cara al usuario? Decisión: README en inglés con nota "UI languages: es (default), en; cómo añadir un idioma" (copiar `es.json`, añadir a `SUPPORTED` y al selector). Actualizar CLAUDE.md (estructura: `web/src/i18n.js`, `locales/`) sin cambiar las reglas del flujo.
9. Verificación final: `python3 -m pytest -q`, `npm test`, `npm run build`, `npm run check:worker`; búsqueda `grep` de caracteres/palabras españolas (`á é í ó ú ñ ¿ ¡`, "Cargando", "conciertos" fuera de locales/data) en `src worker web/src tests tests-js scripts`.

## Archivos a tocar
- Nuevos: `web/src/i18n.js`, `web/src/language-switcher.js`, `web/src/locales/es.json`, `web/src/locales/en.json`, `tests-js/i18n.test.js`, `tests-js/language-switcher.test.js`.
- Eliminados: `web/src/messages.js`, `tests-js/messages.test.js` (sustituidos).
- Modificados: `package.json`, `package-lock.json`, `web/index.html`, `web/src/{app,main,render,view,format,api,styles}.js/css`, `worker/{index,concerts}.js`, `src/concerts.py`, `tests/*.py`, `tests-js/*.test.js`, `README.md`, `CLAUDE.md`, `vite.config.js`, `vitest.config.js`, comentarios de `scripts/` y `.github/workflows/`.

## Tests que lo demuestran
- `i18n.test.js`: es y en tienen exactamente las mismas claves (y mismas variables `{{}}` por clave); valores de es idénticos a los textos actuales; interpolación; plural one/other en ambos idiomas; clave desconocida devuelve la clave; detección (localStorage gana, luego navigator, `en-GB` -> `en`, idioma no soportado -> `es`); `setLanguage` persiste y actualiza `document.documentElement.lang`; localStorage no disponible (lanza) no rompe.
- `language-switcher.test.js` (happy-dom): `<label>` asociado al select, opciones es/en, cambiar a `en` traduce `[data-i18n]`, `title`, `lang`, botón Reintentar/estados y listado sin llamar de nuevo a la API; fechas con `Intl` cambian de formato; el texto malicioso de datos sigue siendo texto.
- `format.test.js`/`view.test.js`: fecha en `en` y `es`, mismo día independientemente de la zona horaria.
- `render.test.js`: se mantiene "sin cadenas de UI literales" y "sin innerHTML" (ampliado a los nuevos módulos); añadir comprobación de que ningún `.js` de `web/src` contiene texto de UI literal.
- Test de inglés: un test en `tests-js` (o pytest) que recorra `src/`, `worker/`, `web/src/*.js`, `tests*/` y falle si encuentra caracteres españoles (`áéíóúñ¿¡`) fuera de `locales/` y de literales de datos de prueba permitidos explícitamente.
- Python: tests existentes ajustados a los mensajes en inglés.

## Criterios de aceptación
1. `python3 -m pytest -q`, `npm test`, `npm run build` y `npm run check:worker` en verde.
2. Sin texto en español en código/comentarios/docstrings/nombres de tests (salvo `locales/es.json`, `data/`, fixtures de datos y alias `publicar.sh`).
3. Por defecto la UI sale igual que hoy en español; con navegador en inglés o selector en `English` sale en inglés (título, h1, estados, fechas, pie, `<html lang>`).
4. La elección persiste al recargar; el selector es navegable por teclado y etiquetado.
5. Añadir un idioma solo requiere un JSON nuevo + una entrada en `SUPPORTED`/selector; sin lógica duplicada por idioma.
6. `data/*.json` y la API `/api/concerts` sin cambios; sin `innerHTML` ni `<script>` inline.

## Riesgos y dudas abiertas
- Tamaño del bundle (+~15 KB gzip de i18next): aceptable; verificar el build.
- Salida de `Intl` depende de la versión de ICU de Node: los tests comparan fragmentos (mes/año), no cadenas completas.
- `<noscript>` no puede traducirse dinámicamente: texto bilingüe.
- Los tests de "sin español" pueden dar falsos positivos con fixtures (ciudades como «Ávila»): lista blanca explícita.
- Versión de `i18next`: confirmar la última estable y compatibilidad con Vite 8/Node 22 antes de fijarla.
- No se necesitan datos de internet (no interviene el `investigador`).
