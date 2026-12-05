# Plan BOLO-59: el bloque «Grupos» de la portada respeta todos los filtros

## Objetivo
En la portada, el bloque «Grupos» debe listar solo los grupos con algún concierto en el resultado visible (ciudad, mes, estilo, q, favoritos y día del calendario). Sin filtros activos sigue siendo el directorio completo.

## Decisión
Reflejar todos los filtros (recomendación del ticket). Así es coherente con el contador de conciertos. Sin filtros activos se muestran todos los grupos, incluidos los que no tienen conciertos, para no perder el directorio. Con algún filtro, el criterio es «grupos con conciertos en el listado». El título pasa a «Grupos con conciertos en esta selección» (clave nueva) y el contador sigue con `directoryCount`.

## Diagnóstico
- `renderList` (`web/src/render.js`, ~l.391) filtra con `filterConcerts` y `state.selectedDate`, pero el directorio vive en `extras`.
- `paintExtras` (`web/src/app.js`, ~l.170) lo pinta con `bandsWithStyle(bands, styles, style)`, leyendo solo `?estilo=` de la URL. Nunca se entera de ciudad, mes, q, fav ni día.
- `extras` solo se repinta en `onStyleChange`, `refreshRoute` y el primer render.
- La página `/styles/:slug` ya filtra por estilo y no cambia. Tampoco cambian `/favorites` ni las sugerencias.

## Pasos
1. `web/src/filters.js`: añadir función pura `bandsWithConcerts(bands, concerts)`. Devuelve los grupos cuyo `slug` aparece en `concerts[].bandSlug`, conservando el orden de `bands`.
2. `web/src/render.js` (`renderList`): nueva opción `opts.onVisible(listed, state)`. Se llama al final de `paintList`, o sea con filtros + día aplicados. Se llama también en el primer pintado y en cada repintado (filtros, quitar día, seleccionar día). Si el filtro de día se queda sin conciertos, `listed` es `[]` y el directorio queda vacío.
3. `web/src/app.js`:
   - Guardar en `extrasData.visibleSlugs` (Set o `null`) y `extrasData.filtered` (bool = `hasFilters(state.filters)` o día seleccionado).
   - Pasar `onVisible` desde `loadAndRender` a `renderList`. Tras guardar los datos, llama a `extrasRedraws.get(extras)?.()`. Evitar bucles: `onVisible` solo toca `extras`, nunca el listing.
   - `paintExtras`, rama home: si `filtered`, usar `bandsWithConcerts(bandsWithStyle(...), visibleConcerts)` con el título `bandsHeadingFiltered`. Si no, el directorio completo como hoy.
   - Si el resultado es 0 grupos, no pintar el bloque (como ya hace `bands.length`), o pintar el contador «0 grupos». Elegir una opción y fijarla en el test. Recomendado: pintar el bloque con «0 grupos», como en el ticket, pero sin lista vacía huérfana.
   - Cuidado con la ruta `style` y `band`: no pasar `onVisible` (o ignorarlo) para no alterar su comportamiento.
4. `web/src/locales/{es,en}.json`: añadir `bandsHeadingFiltered` («Grupos con conciertos en esta selección» / «Bands with concerts in this selection»).
5. Pasar el `bandSlug` de cada concierto: ya está en `toViewModel` (`bandSlug`), no hace falta tocar la API ni el Worker.
6. Docs: una línea en `CLAUDE.md` (bloque Estructura) sobre BOLO-59.

## Tests (vitest, `tests-js/`)
- `filters.test.js`: `bandsWithConcerts` (subconjunto, orden de `bands`, `[]` sin conciertos, ignora `bandSlug` null o desconocido).
- `app-routes.test.js` (o fichero nuevo `home-bands-filters.test.js` con el helper existente): con 4 grupos y conciertos de 2 ciudades/meses.
  - `/?ciudad=Madrid&mes=2027-03` lista solo Ginebras (contador «1 grupo»).
  - Cambiar ciudad/mes en el selector repinta el directorio sin recargar.
  - `?estilo=metal` sin conciertos da «0 grupos» (regresión del comportamiento actual).
  - `?q=` y `?fav=1` reducen los grupos.
  - Seleccionar un día del calendario reduce los grupos y «Quitar filtro de día» los restaura.
  - Sin filtros: los 4 grupos (también los sin conciertos).
  - Cambio de idioma conserva el filtrado y usa el título traducido.
- Regresión: `band-card`, `navigation-flow`, `favorites-*` y `no-unsafe-dom` siguen en verde. Ejecutar `npm run check` y `python3 -m pytest -q`.

## Datos reales
No hacen falta. No interviene el investigador ni cambia `data/`.

## Riesgos y dudas
- Texto del título: puede revisarse (UX) sin impacto técnico.
- Con día seleccionado el directorio cambia al pulsar en el calendario. El contador es `aria-live="polite"`, y podría ser ruidoso para lectores de pantalla (valorar quitar `aria-live` en el directorio filtrado y dejar solo el del listado).
- `matchesFilters` en `app.js` (ancla de hash) duplica lógica de `filterConcerts`. No se toca en este ticket.
- `renderDirectory` también se usa en `/favorites` y `/styles/:slug` (sin filtros): no debe cambiar su firma de forma incompatible.
- Edge: grupos sin concierto futuro desaparecen del bloque en cuanto hay cualquier filtro. Es el comportamiento buscado.
