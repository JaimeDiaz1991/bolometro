# Plan BOLO-20: mostrar el precio de las entradas

## Objetivo
Exponer un campo opcional `price` por concierto (data -> validador Python -> API del Worker -> front con Intl) y mostrarlo junto al botón de entradas, o «Precio por confirmar» si falta, indicando si incluye gastos de gestión.

## Nombre del campo
`price` (no `precio`): `tests-js/english-code.test.js` solo prohíbe tildes/ñ en código (`precio` las pasaría), pero el código y las claves de data/ están en inglés snake_case (`status`, `ticket_url`, `checked_on`) y `data/README.md` dice que `pytest` rechaza otras. Se avisará en el comentario del ticket que `precio` del ticket se llama `price`. Las claves i18n y los textos en español viven solo en `locales/`.

## Esquema JSON (opcional; ausente/`null` = desconocido)
```json
"price": {
  "min": 18,              // número >= 0, EUR, obligatorio si hay price
  "max": 25,              // número >= min, o null/ausente (= «desde»); igual a min = precio único
  "currency": "EUR",      // solo "EUR" por ahora (lista cerrada CURRENCIES)
  "fees_included": false, // true | false | null (null = la fuente no lo dice)
  "door_min": 22,         // opcional: precio en taquilla si la fuente distingue; número >= 0 o null
  "source": "https://...",// https, donde se leyó el precio (obligatorio)
  "checked_on": "2026-12-03" // AAAA-MM-DD (obligatorio)
}
```
Anticipada = `min`/`max`; taquilla = `door_min`. Importes en euros, número JSON (no texto). `status: "free"` no necesita `price`.

## Pasos
1. `src/concerts.py`: dataclass `Price` (min, max, currency, fees_included, door_min, source, checked_on); `Concert.price: Optional[Price] = None`; `_optional_price(record, position)` siguiendo `_optional_status` (None/`""` -> None). Rechazar: no objeto, min/max/door_min no numéricos o bool o negativos o NaN, max < min, moneda fuera de lista, `fees_included` no bool/null, `source` no https, fechas no ISO, claves obligatorias ausentes.
2. `tests/test_concerts.py`: casos válidos (rango, solo min, único, door_min, sin price, null) y cada rechazo anterior; que los datos reales cargan.
3. `worker/concerts.js`: `normalizePrice(value)` (exportado, junto a `normalizeStatus`) que devuelve el objeto saneado o `null` si es inválido (mismas reglas, `source` no https -> price `null`); añadir `price: normalizePrice(c.price)` en `concertsResponse`.
4. `tests-js/concerts.test.js` y `tests-js/worker.test.js`: la API expone `price` (siempre presente, `null` si falta o es basura), descarta https inválido, no filtra campos extra.
5. `web/src/format.js`: `formatPrice(price, locale)` con `Intl.NumberFormat(locale, {style:"currency", currency, minimumFractionDigits: 0 si entero, 2 si no})`. Devuelve `{ text, feesKey, doorText }` o null. Casos: solo min -> clave i18n `priceFrom` («desde {{amount}}»); min<max -> `priceRange` («{{min}} – {{max}}», formatear con `formatRange` o dos formatos); min==max -> importe solo. `fees_included` true -> `priceFeesIncluded`, false -> `priceFeesExtra` («+ gastos de gestión»), null -> nada. `door_min` -> `priceDoor` («{{amount}} en taquilla»).
6. `web/src/view.js`: en `toViewModel` añadir `price: formatPrice(c.price, locale)` (ya localizado, como `statusLabel`). Si `status` es `free` no mostrar precio; `cancelled`/`postponed` tampoco.
7. `web/src/render.js`: en `concertItem`, `el("span", {class:"price"}, ...)` antes del enlace de entradas (solo `textContent`, nada de innerHTML); si no hay precio y el concierto no es `free`/`off`, `t("pricePending")` con clase `price price-pending`. Estilo en `web/src/styles.css` (contraste: `theme-contrast.test.js`).
8. `web/src/locales/{es,en}.json`: `priceFrom`, `priceRange`, `priceFeesIncluded`, `priceFeesExtra`, `priceDoor`, `pricePending` («Precio por confirmar» / «Price to be confirmed»). `i18n.test.js` ya comprueba paridad de claves.
9. `data/README.md`: documentar `price` y la regla de no inventar. Investigador: ver abajo.
10. Ejecutar `python3 -m pytest -q`, `npm test`, `npm run build`.

## Tests que lo demuestran
- Python: validación de `price` (válidos e inválidos) y datos reales.
- Worker (`concerts.test.js`, `worker.test.js`): campo en la API, saneado, `null` por defecto.
- Front: `format.test.js` (es/en, entero/decimal, rango, desde, único, gastos, taquilla, `null`), `view.test.js` (price en el view model; omitido en free/cancelled/postponed), `render.test.js` (texto del precio, «Precio por confirmar», sin innerHTML), `i18n.test.js` (claves es/en).
- `english-code.test.js` debe seguir pasando (sin tildes en código ni tests; los textos españoles solo en locales o en tests de i18n).

## Datos reales (investigador)
Para cada concierto de `data/concerts-itaca-band.json` con `ticket_url` (woutick, ticketvip, etc.), leer en la página de venta: precio mínimo y máximo de entrada general, si se indica «gastos de gestión incluidos/no incluidos», y precio en taquilla si lo dan. Dejarlo como el objeto `price` de arriba dentro de cada concierto, con `source` = URL de venta donde se leyó y `checked_on` = fecha de hoy; apuntar fuentes y dudas en `notas/investigacion.md`. Si la página no muestra precio (agotado, JS que no se puede leer, sin dato), NO poner `price` (o `null`). No inventar ni estimar.

## Riesgos y dudas
- Muchas páginas de venta cargan precios por JS o piden cookies: puede que pocos conciertos tengan precio; la UI debe verse bien con «Precio por confirmar».
- Los precios cambian por tramos; `price.checked_on` propio permite más adelante avisar de precio antiguo (fuera de alcance; el aviso actual de `checked_on` del concierto no se toca).
- Min==max se interpreta como precio único y max ausente como «desde»: decisión de diseño, documentada en README.
- Solo EUR; otra moneda requeriría ampliar `CURRENCIES` en Python y Worker (se mantienen sincronizadas como `STATUSES`).
- Accesibilidad: el precio es texto visible en el flujo del enlace de entradas, sin depender del color.
