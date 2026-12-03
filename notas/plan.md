# Plan BOLO-17: aviso de datos desactualizados por concierto

## Objetivo
Mostrar junto a cada concierto un aviso «Comprobado hace N semanas/días» cuando `checked_on` supere un umbral de días configurable, calculado con «hoy» en Europe/Madrid, con textos i18next (es/en) y plural correcto.

## Hallazgos del repo
- El dato se llama `checked_on` (JSON y Python); `comprobado_el` es solo el nombre en el ticket. Cada concierto de `data/concerts-itaca-band.json` ya lo tiene (hoy `2026-12-02`).
- El Worker (`worker/concerts.js`, `concertsResponse`) NO lo expone, y `tests-js/concerts.test.js:155` ("does not expose checked_on") lo exige. Hay que cambiar esa decisión: exponer `checked_on` y reescribir ese test.
- `web/src/view.js` `toViewModel(data, locale, today)` ya recibe «hoy» (`todayMadrid()` de `format.js`) y `daysUntil(iso, today)` calcula diferencias en días. `render.js` `concertItem` construye cada `<li>` con `createElement`/`textContent`.
- Las claves plurales siguen el patrón `_one`/`_other` (p. ej. `daysLeft_*`). `i18n.test.js` comprueba el catálogo.

## Pasos
1. Worker: en `concertsResponse` añadir `checked_on: c.checked_on ?? null` a cada concierto. Actualizar `tests-js/concerts.test.js` (el test pasa a "exposes checked_on", y a `null` si falta) y `tests-js/worker.test.js` (el JSON de la API lo incluye).
2. Lógica pura en `web/src/staleness.js` (nuevo, comentarios en inglés como el resto):
   - `export const STALE_AFTER_DAYS = 14;` con comentario que documente qué es, la unidad (días naturales) y cómo cambiarlo.
   - `staleness(checkedOn, today, threshold = STALE_AFTER_DAYS)` devuelve `null` si `checkedOn` falta o es inválido (no ISO `YYYY-MM-DD`), si es futuro o si `días <= threshold`. Si no, devuelve `{ unit: "day" | "week" | "month", count }`. Se usa `daysUntil(checkedOn, today)` invertido. Conversión: <14 días -> days (solo posible si el umbral es menor); <60 días -> `Math.floor(d/7)` semanas; >=60 -> `Math.floor(d/30)` meses. Definir esos tramos en constantes.
3. `view.js`: en cada concierto añadir `staleness: staleness(c.checked_on, today)`. Sin mutar nada más; `today` sigue siendo `todayMadrid()` por defecto.
4. Catálogos `es.json` y `en.json`, claves con plural por unidad: `staleDays_one/_other`, `staleWeeks_one/_other`, `staleMonths_one/_other`.
   - ES: «Comprobado hace {{count}} semana» / «Comprobado hace {{count}} semanas» (igual para día/mes).
   - EN: «Checked {{count}} week ago» / «Checked {{count}} weeks ago» (igual para day/month).
   - Sin textos fijos en el JS.
5. `render.js` `concertItem`: si `c.staleness`, añadir al `details` un `<span class="stale-data">` con `t("stale" + Unit, { count })`. Solo `textContent`. Cuidar que no choque con la clase `.stale` ya usada por `renderStaleNotice`: usar `class="data-age"`. Estilo discreto en `styles.css` (color atenuado, tamaño pequeño, contraste AA en modo claro y oscuro con variables existentes; `theme-contrast.test.js` debe seguir pasando).
6. Tests (vitest, `tests-js/`):
   - `staleness.test.js`: `checked_on` igual a hoy, justo en el umbral (sin aviso), umbral+1 (aviso), 3 semanas (21 d -> `week`, 3), 1 semana, meses (60 y 75 d), futuro, `null`/`undefined`/formato inválido, umbral personalizado, y que «hoy» en Madrid sea el criterio (p. ej. `todayMadrid(new Date("2026-12-31T23:30:00Z"))` es `2027-01-01` y cruza el umbral).
   - `view.test.js`: el view model incluye `staleness` según `today` inyectado.
   - `render.test.js` (o `staleness-render.test.js`): con dato viejo aparece el aviso con el texto es y, tras `changeLanguage("en")`, en inglés; plural correcto con 1 y con >1; sin aviso con dato reciente o sin `checked_on`; el texto se inserta como texto (sin `innerHTML`).
   - `i18n.test.js`: ambos catálogos tienen las 6 claves y `_one`/`_other` distintos; si hay un test de paridad de claves, debe pasar.
7. Documentación: `data/README.md` (o CLAUDE.md "Estructura") mencionar que `checked_on` se publica en la API y alimenta el aviso, y la constante `STALE_AFTER_DAYS`.
8. Verificación final: `python3 -m pytest -q`, `npm test`, `npm run build`.

## Datos externos
No hacen falta. No interviene el `investigador`.

## Riesgos y dudas
- Con los datos actuales (`checked_on` 2026-12-02) no se vería ningún aviso hasta pasados 14 días; los tests con «hoy» inyectado lo cubren. No tocar `data/` para forzar la demo.
- Cambiar el contrato del Worker (nuevo campo): es aditivo y no rompe a clientes, pero el test que lo prohibía hay que revertirlo de forma explícita.
- Umbral por defecto 14 días es una suposición razonable; el ticket solo pide que sea configurable.
- Redondeo hacia abajo en semanas/meses: «3 semanas» para 21–27 días. Documentarlo en el código.
- Mantener `english-code.test.js` (código y comentarios en inglés) verde.
