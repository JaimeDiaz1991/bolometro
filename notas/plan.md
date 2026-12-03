# Plan BOLO-7: pie de página con fecha de última actualización y versión desplegada

## Objetivo
Mostrar en el pie de la web «Última actualización: <fecha>» y «Versión <X.Y.Z>», tomadas del build (archivo `VERSION` y fecha del build) y no escritas a mano, traducidas es/en.

## Situación actual (importante)
- `web/src/render.js` (`sourcesFooter`) ya pinta `t("updated", {date: view.updated})` = «Última actualización: <updated_on de data/>». Es la fecha de los DATOS, no del despliegue.
- Para no tener dos «Última actualización» confusas: la fecha de datos pasa a la clave nueva `dataUpdated` («Datos actualizados: {{date}}» / «Data updated: {{date}}») y la clave `updated` (con su texto actual) se reutiliza para la fecha del build. Si el orquestador prefiere otra cosa, avisar (ver riesgos).

## Enfoque
- `vite.config.js`: leer `VERSION` (trim) con `node:fs` y calcular la fecha del build en `YYYY-MM-DD` (UTC, `new Date().toISOString().slice(0,10)`). Exponerlos con `define`:
  `__APP_VERSION__` y `__BUILD_DATE__` (JSON.stringify). Permitir override por env `BUILD_DATE` (reproducible/testeable) y validar formato (`/^\d+\.\d+\.\d+$/` y fecha ISO); si falla, `throw` en el build.
- Nuevo `web/src/build-info.js`: exporta `BUILD_INFO = { version, date }` usando `typeof __APP_VERSION__ !== "undefined" ? ... : ""` (así funciona en vitest sin define y en dev). Sin `innerHTML`.
- Nuevo `web/src/site-footer.js`: `renderSiteFooter(container, info = BUILD_INFO)` que vacía el contenedor y añade `<p>` con `textContent` (`t("updated",{date})` y `t("version",{version})`); si falta un dato, omite esa línea; si faltan ambos, no pinta nada.
- `web/index.html`: `<footer id="site-footer" class="build-info"></footer>` dentro de `<main>` tras `#listing` (sin script inline; sin JS queda vacío).
- `web/src/main.js`: llamar a `renderSiteFooter` al arrancar y en el `onChange` del selector de idioma (repintar al cambiar idioma).
- Locales `es.json`/`en.json`: añadir `version` («Versión {{version}}» / «Version {{version}}») y `dataUpdated`; `updated` se mantiene. Mismas claves en ambos idiomas.
- `render.js`: `sourcesFooter` usa `t("dataUpdated", ...)`.
- `web/src/styles.css`: estilo discreto para `.build-info` (texto pequeño, color atenuado, como `footer.sources`).
- `vitest.config.js`: añadir los mismos `define` (versión de prueba fija) solo si hace falta; preferible no depender de ello y pasar `info` por parámetro en los tests.
- CI (`.github/workflows/ci.yml`): no requiere cambios, ya hace `npm run build` en `deploy` tras el checkout (el build lee `VERSION` y la fecha del momento del despliegue). No tocar `VERSION`. Comentarios y código en inglés (test `english-code.test.js`).

## Pasos
1. Escribir tests (rojos) para `build-info` y `site-footer`; actualizar tests existentes por el cambio `updated` -> `dataUpdated` en el pie de fuentes.
2. Extraer en `vite.config.js` una función exportada (`buildDefines({ versionFile, env, now })`) para poder testearla.
3. Implementar `build-info.js` y `site-footer.js`; HTML, main.js, locales, render.js, CSS.
4. `npm test`, `python3 -m pytest -q`, `npm run build` y comprobar que `dist/assets/*.js` contiene `0.5.0` y la fecha de hoy (grep).

## Tests
- `tests-js/build-config.test.js`: `buildDefines` lee el contenido de un `VERSION` temporal (con salto de línea final), usa `BUILD_DATE` si existe, si no la fecha de `now` en ISO; rechaza versión mal formada y fecha inválida; `JSON.stringify` correcto.
- `tests-js/site-footer.test.js` (happy-dom): pinta fecha y versión con `info` dado en es y en en (tras `setLanguage`); repinta sin duplicar; con valores tipo `<b>x</b>` no crea elementos (solo texto); omite línea si falta un dato; nada si faltan ambos.
- `tests-js/build-info.test.js`: sin `define` devuelve cadenas vacías; con `vi.stubGlobal("__APP_VERSION__", "1.2.3")` devuelve el valor (import dinámico tras `vi.resetModules()`).
- `tests-js/i18n.test.js`: claves `version` y `dataUpdated` en ambos idiomas (ya hay test de paridad de claves; comprobar que cubre).
- `tests-js/render.test.js` y `language-switcher.test.js`: ajustar el texto esperado a «Datos actualizados» / «Data updated»; en language-switcher comprobar que el pie `#site-footer` cambia de idioma.
- Verificación manual de build: grep en `dist/` de la versión actual.

## Datos de internet
No hacen falta; no interviene el `investigador`.

## Riesgos y dudas
- Semántica de «Última actualización»: se asume fecha del despliegue/build; la de los datos se renombra a «Datos actualizados». Si el ticket quería conservar el texto antiguo para los datos, hay que elegir otro rótulo para uno de los dos.
- La fecha es la del build en UTC (puede diferir un día de Europe/Madrid cerca de medianoche); aceptable, o formatear en Europe/Madrid con `Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Madrid"})` (preferible, mismo criterio que el Worker).
- La versión mostrada es la de `VERSION` en el commit construido: el despachador sube `VERSION` antes de fusionar, así que coincide con la release; en un PR/dev mostrará la versión previa.
- `define` en `vitest` no se aplica: por eso `build-info.js` usa `typeof`.
- No modificar `VERSION` ni hacer push/merge/despliegue.
