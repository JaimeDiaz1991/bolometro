# Plan BOLO-173: SSR 2, portada y ficha de grupo

## Objetivo
Que `/`, `/en`, `/bands/:slug` y `/en/bands/:slug` lleven los conciertos en el HTML del Worker, con caché en el edge, visibles sin JS y con el cliente actual encima.

## Decisiones (solución mínima)
- El cliente NO cambia de render: el Worker pinta una versión reducida en `#listing` y la SPA la sustituye entera al llegar los datos. Sin islas, sin CSS nuevo, sin i18next ni `view.js` en el Worker (idioma global mutable).
- Es una desviación temporal del ADR 0003 ("la plantilla es el único render"), impuesta por el ticket. Un test de paridad vigila los dos caminos.
- Fila: fecha, grupo (enlace a la ficha), sala, ciudad, hora o puertas, estado (cancelado, aplazado, agotado) y enlace de entradas. Sin precio, sello de venta, filtros ni favoritos (llegan con el JS).
- `/styles`, fichas de concierto y `/entradas` no se tocan.

## Pasos
1. `npm ci && npm run build && npm run size`: anotar el JS inicial. El margen es de unos 100 B gzip (75083 medidos en el ADR, umbral 75200).
2. `worker/html.js`: copiar `html` y `httpsUrl` de `spikes/ssr/templates.js`. Test de escape.
3. `worker/ssr.js` (puro), textos desde `es.json`/`en.json`, fechas con `Intl` y `timeZone: "UTC"`:
   - `homeListing({concerts, lang, today})` y `homeExtras({bands, styles, lang})` (enlaces a grupos y estilos).
   - `bandListing({band, styles, concerts, lang, today})`: cabecera con nombre, estilos, bio y enlaces saneados (`sanitizeProfile`), y la lista o "sin conciertos".
   - Marcado con las clases actuales: `li.month-group > h2.month-heading + ul > li.concert > .date-block + .details`. Un festival en curso va en el mes actual.
   - El enlace de entradas va DENTRO de `.details`: `.row-actions` se oculta en móvil.
   - Entradas solo si es https, no está cancelado, aplazado ni agotado (también `ticket_check.availability`) y `ticket_check` no es `broken`/`mismatch`. Revisar `view.js` para aplicar la misma regla.
   - Sin `style=`, scripts ni `on*` (CSP). Se pintan todos los conciertos (sin el tope de 50).
4. Inyección en `index.html` (en `worker/ssr.js`):
   - `#listing`: contenido, `data-ssr` y `aria-busy="false"`. `#extras`: enlaces, solo en la portada.
   - Vaciar el `<noscript>` "necesita JavaScript" solo en estas rutas.
   - En EN, traducir en servidor los textos `data-i18n` visibles (`skipToContent`, `stripTag`, `heading`).
   - Usar reemplazos con función (no cadena, por los `$` en los datos). Probar contra el `web/index.html` real.
5. `worker/index.js`: `homePage` y la rama `bands` de `withMeta` usan lo anterior. Slug desconocido: igual que hoy (404 + noindex). Borrar `homeNoscript` y `bandNoscript` de `seo.js` y adaptar sus tests.
6. Caché (patrón de `cachedConcerts`): solo GET/HEAD con 200.
   - Clave: origen + ruta canónica (idioma y slug) + `dataVersion` + día de Madrid + `CF_VERSION_METADATA.id`. La query no entra (el HTML no depende de ella).
   - Sin id de despliegue no se cachea: un HTML viejo apuntaría a assets con hash que ya no existen.
   - Copia en el edge con `storedCacheControl(now)`. Al navegador se mantiene `public, max-age=0, must-revalidate` + ETag/304 (no usar el `max-age=300` de la API, por el mismo motivo).
   - Se conserva `speculation-rules`; las cabeceras de seguridad ya se aplican en `handle`. Un fallo de la caché cuenta como MISS. No guardar 404 ni errores.
7. `web/src/app.js` (`loadAndRender`), cambio mínimo:
   - Leer y borrar `container.dataset.ssr` al entrar (se consume una vez, para que no afecte a otra ruta).
   - Con SSR, no pintar el esqueleto.
   - Si la primera carga falla, conservar el HTML y añadir solo `renderStaleNotice` con reintento.
   - `aria-busy="true"` ya se pone de forma síncrona, así que `open()` de e2e no necesita cambios.
8. `npm run check`, `npm run size` (dentro de 75200 B de JS y 15360 B de CSS, sin subir umbrales), `npm run test:e2e`.
9. Actualizar `CLAUDE.md` (dos líneas) y la nota de migración en el ADR 0003.

## Tests que lo demuestran
- `tests-js/ssr.test.js`: escape de datos hostiles, regla de entradas (matriz de estados), ES/EN, sin conciertos, festival en curso.
- Paridad: para los mismos datos, grupo, fecha, sala, ciudad y URL de entradas del SSR coinciden con `renderList` (happy-dom).
- Worker: las 4 rutas traen las filas; 404 de slug desconocido; HIT de caché; clave distinta por idioma, día y despliegue; sin id no se cachea; 304; HEAD.
- Cliente: con `data-ssr` no hay esqueleto; si falla el fetch, el contenido sigue.
- `e2e/ssr-no-js.spec.js` con `javaScriptEnabled: false`, en escritorio y móvil: conciertos y enlaces visibles en las 4 rutas (slug sacado de `/api/concerts`; axe no corre sin JS).

## Datos de internet
No hacen falta.

## Riesgos y dudas
- Presupuesto JS: si el paso 7 no cabe, recortar bytes en el mismo archivo, no subir el umbral.
- Salto visual al sustituir el HTML por la vista completa (barra, destacado, franja), y también con filtros en la URL (se ve todo un instante). Revisar CLS y LCP en el job `lighthouse` del PR.
- Sin JS siguen visibles el selector de idioma y el sello invisible de cabecera, sin función; `?city=` y similares no filtran.
- La Cache API no guarda en `*.workers.dev` (sin verificar): puede no haber HIT en producción.
- Sale sin preview: la reversión es revertir el PR. El ADR proponía una variable en `wrangler.jsonc`; se omite por tamaño (decisión del orquestador si la quiere).
