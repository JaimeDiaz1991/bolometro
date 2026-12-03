# Plan BOLO-11: compartir un concierto (Web Share API y copiar enlace)

## Objetivo
Añadir a cada concierto un botón «Compartir» (navigator.share, o copiar enlace con aviso «Enlace copiado» en aria-live) y un ancla propia (`#2027-02-05-burgos`) que resalta el concierto al abrir la página.

## Pasos
1. Nuevo módulo `web/src/share.js` (puro, sin DOM salvo lo inyectado), siguiendo el estilo de `ics.js`:
   - `concertAnchor(concert)` -> `${date}-${slug(city)}`: minúsculas, sin tildes (NFD), no alfanumérico -> `-`, recortado. Ej: `2027-02-05-burgos`, `2027-03-01-a-coruna`.
   - `uniqueAnchors(concerts)` -> si dos conciertos repiten fecha+ciudad, el segundo lleva `-2`, etc. (ids únicos y estables).
   - `shareUrl(anchor, loc = location)` -> `origin + pathname + "#" + anchor`. Sin los filtros de `?city=` para que el enlace sea limpio.
   - `shareConcert({ title, text, url }, { nav = navigator, clipboard })` -> devuelve `"shared" | "copied" | "cancelled" | "failed"`. Usa `navigator.share` si existe (y `canShare` no lo niega). Un `AbortError` es «cancelled» y no muestra aviso. Si no hay share, o falla por otra causa, usa `navigator.clipboard.writeText`. Si tampoco hay clipboard, fallback con `<textarea>` temporal y `document.execCommand("copy")`. Si todo falla devuelve "failed".
2. `web/src/render.js` (`concertItem`):
   - `li.id = anchor` (los anchors vienen de `uniqueAnchors(filtered)`, calculados en `renderList` y pasados a `concertItem`). `tabindex="-1"` en el `li` para poder enfocarlo al llegar por ancla.
   - Botón `button.share` (`type="button"`, texto `t("share")`, `aria-label` = `t("shareFor", {city, date})`) en `details`, junto a `.calendar-actions` (reutilizar ese contenedor o crear `.concert-actions`; decidir el programador, sin romper los tests de BOLO-10).
   - Aviso: un único `<p class="share-status" role="status" aria-live="polite">` por lista, creado una vez en `renderList` (las regiones live deben existir antes de cambiar su texto). Tras copiar: `textContent = t("linkCopied")`; vaciar a los ~4 s con setTimeout. Si "failed": `t("shareFailed")`. Nada de innerHTML.
   - Compartir: `title` = artista + ciudad, `text` = `t("shareText", {artist, city, venue, date})`, `url` = shareUrl.
   - Exportar un objeto `sharer` (como `fileDownloader`) para poder sustituirlo en tests si hace falta.
3. Resaltado al abrir con ancla (el contenido llega de forma asíncrona, así que `:target` solo no basta):
   - `web/src/app.js`: tras el primer pintado (`finally` de `loadAndRender`) y en `hashchange`, llamar a `highlightFromHash(container)` (función en `share.js` o `render.js`): busca `document.getElementById(decodeURIComponent(location.hash.slice(1)))` dentro de `container`, quita `.highlight` de otros, añade `.highlight`, `scrollIntoView({block:"center"})` (protegido si no existe, para happy-dom) y `focus({preventScroll:true})`. Solo en la carga inicial y `hashchange`, no en cada repintado por idioma/filtro (evita saltos).
   - Si el ancla existe en los datos pero los filtros de la URL la ocultan, limpiar los filtros en la carga inicial para que se vea (decisión a confirmar en tests).
   - Si el ancla no existe: no hacer nada, sin error.
4. `web/src/styles.css`: `.concert.highlight` (outline/fondo con `--accent`, respetando prefers-reduced-motion; animación opcional breve), `.share` con el mismo estilo que `.add-to-calendar`, `.share-status` visible como mensaje discreto (y reservar su sitio para no desplazar el contenido), `scroll-margin-top` en `.concert`.
5. i18n `web/src/locales/es.json` y `en.json`, mismas claves y mismas variables (hay test de paridad): `share` («Compartir»/«Share»), `shareFor`, `shareText`, `linkCopied` («Enlace copiado»/«Link copied»), `shareFailed`.
6. Versión: NO tocar `VERSION` (lo hace el despachador/orquestador).

## Tests (vitest, happy-dom; ejecutar `npm test` y `python3 -m pytest -q`)
- `tests-js/share.test.js` (puro): `concertAnchor` (tildes, espacios, ñ, caracteres raros, `2027-02-05-burgos`), `uniqueAnchors` con duplicados, `shareUrl` sin filtros, y `shareConcert` con `nav` falso: usa share cuando existe; AbortError -> "cancelled" sin copiar; sin share -> clipboard.writeText con la URL -> "copied"; share que falla -> cae a clipboard; sin clipboard -> fallback execCommand; todo falla -> "failed".
- `tests-js/share-render.test.js` (DOM): cada `li.concert` tiene `id` esperado y un `button.share` con aria-label; clic con `navigator.share` mockeado llama con título/texto/url correctos; sin share, clic copia y `.share-status` (role=status/aria-live=polite) contiene «Enlace copiado» y se vacía con fake timers; en inglés dice «Link copied»; textos de concertos con `<script>`/HTML no se interpretan; ids únicos con duplicados.
- Resaltado: con `location.hash` (o `history.replaceState`) apuntando al id, tras `loadAndRender` el `li` tiene `.highlight` y recibe foco; ancla inexistente no lanza error; `hashchange` mueve el resaltado.
- `tests-js/i18n.test.js` / test de paridad existente debe seguir pasando con las claves nuevas; `english-code.test.js` exige identificadores en inglés (cuidado con nombres de funciones/variables nuevas).
- Los tests existentes (`render.test.js`, `add-to-calendar-render.test.js`, `filters-render.test.js`) no deben romperse.

## Datos reales
No hacen falta; no interviene el investigador.

## Riesgos y dudas
- `navigator.share` exige contexto seguro (HTTPS) y gesto del usuario: el Worker ya va por HTTPS; en escritorio sin share (Firefox) se usa copiar. `clipboard.writeText` también exige HTTPS, de ahí el fallback.
- Ids con ciudad con caracteres no latinos darían slug vacío: caer a `${date}` + sufijo numérico.
- Repintados por idioma/filtros recrean el DOM: el `.highlight` se perdería. Mantener el id resaltado en `state` (p. ej. `state.highlightId`) si se quiere conservarlo; mínimo aceptable: solo al abrir.
- Los repintados reemplazan la región `aria-live`: por eso se crea una vez por `renderList` y se rellena después del clic; verificar que el aviso sobrevive (si se repinta tras copiar, se pierde; aceptable).
- Anclas con filtros activos: ver paso 3 (limpiar filtros si ocultan el concierto anclado).
- Un cambio de ciudad en los datos cambia el ancla y rompe enlaces ya compartidos; aceptable.
