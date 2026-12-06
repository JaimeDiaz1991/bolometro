# Plan BOLO-111: filtro de rango de fechas (Cartel 6/7)

**Objetivo:** sustituir el filtro de mes y el calendario grande por un botón de fechas en la barra, con atajos y selector de rango. Sin datos nuevos de internet.

## Decisiones
- Estado: `filters.from`/`filters.to` (ISO, solo presentes si hay rango; un día = from==to) sustituye a `filters.month`.
- URL: `?from=&to=`. Antiguos `?mes=` (el real en el código) y `?month=` (el del ticket) -> día 1..último del mes (desde hoy si es el actual).
- Validación (como BOLO-57): formato/fecha imposible, from>to, solo uno de los dos o rango entero pasado => se limpia de la URL con toast `invalidFilters`. from pasado con to futuro => se recorta a hoy. Un rango válido sin conciertos se conserva.
- Solape: un festival entra si `c.date <= to && (c.dateEnd ?? c.date) >= from`; los puntos rojos marcan todos sus días.
- `state.selectedDate` desaparece; `state.mapCity` sigue igual.

## Pasos
1. `web/src/date-range.js` (nuevo, puro, sobre `shared/dates.ts`; hoy = `todayInMadrid()`):
   - `presetRange(id, today)`: any, today, weekend (vie-dom; sáb/dom desde hoy hasta dom), 7d (hoy+6), 30d (hoy+29), 3m (hasta el día anterior a hoy+3 meses).
   - `pickDay({from,to,pending}, day)`: 1º fija from=to=day y pending; 2º ordena y cierra; 3º reinicia.
   - `monthRange(ym, today)`, `rangeLabel(from,to,locale)` («Cualquier fecha»/«12 dic»/«10 ene – 15 feb»), `daysWithConcerts(concerts)`, `overlaps(c, from, to)`.
   - Mover aquí de `calendar.js` lo reutilizado: `addMonths`, `buildMonthGrid`, `monthTitle`, `weekdayLabels`, `dayLabel`.
2. `filters.js`: `readFilters` (from/to/mes/month), `writeFilters`, `hasFilters`, `filterConcerts` (usa `overlaps`), `sanitizeFilters`; quitar `months`.
3. `web/src/date-picker.js` (nuevo, DOM con `el`): `renderDateFilter({filters, concerts, state, update, countFor})` -> `[boton#dates-toggle, dialog#dates-panel.sheet]`.
   - Botón con icono SVG (createElementNS), `aria-expanded`, `aria-controls`. Reutilizar `initSheet`/`openSheet`/`closeSheet` y el patrón anclado en >=48rem de `filter-bar.js` (generalizar `openPanel`, listeners Escape/clic fuera y `restorePanel` a ambos paneles, `state.panelOpen = "filters"|"dates"`).
   - Asa, «Fechas», «Cerrar»; atajos `aria-pressed`; «Desde → Hasta» (pulsar Desde reinicia); meses desde el actual en carril `scroll-snap-type: x mandatory`. Renderizar como mínimo 3 y hasta el mes del último concierto o de `to`.
   - Flechas con `aria-label` del mes destino, deshabilitada la anterior en el mes actual (`scrollTo`/`scrollBy`, con guarda para happy-dom). Escritorio 2 meses visibles.
   - Día = `button` con `aria-label` «10 de enero, hay conciertos», `aria-current="date"` hoy, `disabled` pasados, `aria-pressed` si está en el rango, punto `aria-hidden`. Botón «Todo enero» por mes. Leyenda «Hay conciertos».
   - Vista previa en `pointerenter`/`focus` solo si `matchMedia("(hover:hover)")` y hay pending: clase `.preview` y texto «10 ene – 25 ene: N concierto(s). Pulsa para confirmar». En táctil: «Ahora toca el último día».
   - Pie fijo: resumen `role="status"`, «Borrar», «Ver N conciertos» (cierra).
   - **Repintado:** cada toque llama a `update()`, que repinta todo. Guardar en `state` `datesPending`, el mes visible (scroll) y el día enfocado, y restaurar foco y scroll tras repintar (ampliar `focusAfterRepaint` en `render.js`).
   - Los puntos usan `filterConcerts(concerts, {...filters, from:"", to:""}, favorites.list())`; el estilo ya viene filtrado del servidor (usar `view.concerts`, no `optionConcerts`).
4. `filter-bar.js`: meter el botón en la barra; quitar `selectField("filter-month")`, `monthText` del panel y `month` de `activeInPanel`; etiqueta quitable de rango en `activeTags` (borra from y to). El botón existe también donde no hay `withFavorites`. `announceCount`: contemplar `#dates-panel` modal (hoy solo `#filters-panel`).
5. `render.js`: quitar `renderCalendar`, `dayNote`, `selectedDate`, `delete state.month`; `emptyText` y `FILTER_PARAMS` con el rango (claves `noConcertsDates`, `noConcertsCityDates`). Revisar `pickFeatured`.
6. `app.js`: `matchesFilters` con `overlaps`; quitar `delete current.month` y poner a cero `datesPending`.
7. Borrar `calendar.js` y `calendar-render.js` (mirar antes con Grep `isIsoDate`, `monthLabel` y otros importadores). No tocar `.calendar-actions` ni los `.ics` (añadir al calendario).
8. `locales/{es,en}.json`: textos nuevos; quitar los del calendario y mes sin uso.
9. `styles.css`: quitar CSS del calendario; nuevo bloque con container queries, celdas `aspect-ratio: 1` y min 44px (`--target`), pasados atenuados, hoy en `--red`, vista previa `dashed` dentro de `@media (hover: hover)`, atajos en fila deslizable. Nota: 7x44 = 308px, así que en 375px (y 320px) reducir el padding lateral del mes y sin gap. Solo tokens; si el baseline encoge, `node scripts/update-tokens-baseline.mjs`. Nada de `style=` inline.
10. Docs: `CLAUDE.md` (sustituir líneas BOLO-52/69, BOLO-59, BOLO-110 «botón Fechas» pendiente) y `/design` si menciona el calendario.

## Tests
- Nuevo `tests-js/date-range-filter.test.js` (`date-range.test.js` ya existe, es de festivales): atajos con hoy viernes, sábado, domingo y lunes; orden inverso; doble toque; 3er toque; «Todo mes»; etiqueta; solape festival.
- Nuevo `tests-js/date-picker.test.js`: aria del botón y los días, pasados deshabilitados, puntos según otros filtros, flechas, teclado (botones nativos, foco conservado), Borrar, «Ver N».
- `filters.test.js`/`filters-render.test.js`: URL from/to, inválidos, conversión de `mes`/`month`.
- Borrar `calendar.test.js`, `calendar-render.test.js`, `day-filter.test.js`; adaptar los que usen mes o calendario (`render`, `filter-bar`, `home-bands-filters`, `month-groups`, `featured`, `nearby-ui`, `band-card`, `poster-row`, etc.). Fijar «hoy» con fake timers.
- `e2e/date-filter.spec.js` (375px, no se ejecuta): Este finde, rango deslizando al mes siguiente, «Ver N», captura. Actualizar `e2e/aria.spec.js`.
- Verificación: `npm run check`.

## Riesgos
- Repintado completo con la hoja abierta (foco, scroll, anuncios): es lo más delicado.
- El ticket dice `?month=` pero la app usa `?mes=`: se aceptan ambos.
- Arrastre con el dedo fuera de alcance. Sin verificar en navegador real.
- Presupuesto: muchos tests antiguos dependen del calendario; ejecutar vitest pronto y corregir solo lo que falle.
