# Plan BOLO-82: «Precio por confirmar» en 14 conciertos cuya ticketera sí publica el precio

## Objetivo
Que los 14 conciertos de Lagwagon, Talco y Ginebras muestren «X €» (con gastos si se conocen) en lugar de «Precio por confirmar», con los datos verificados en navegador, y que el extractor lea el precio de HFMN Crew cuando aparezca en el texto visible.

## Hallazgo clave (confirmado por el coordinador)
`curl` a la URL de HFMN Crew (item=62957) devuelve HTML sin precio (ni «€», ni «gastos», ni JSON-LD): el selector se renderiza en cliente. Consecuencias:
- Los datos del ticket (verificados en navegador el 2026-12-04) son la única fuente para los 14 conciertos; no se pueden reproducir con `curl`/`--online`.
- El extractor solo puede leer precio si aparece en el texto visible del HTML recibido (p. ej. HTML renderizado o guardado desde el navegador y pasado con `--offline`). Con el HTML sin renderizar devuelve `None` y no se inventa nada.
- El monitor nunca debe borrar un precio fresco por no encontrarlo en HFMN (ya lo cumple `apply_verification`, ver paso 3), ni sobrescribirlo con `None`.

## Hallazgos del código
- `price` ya existe en el modelo (`src/concerts.py`: `min`, `max`, `currency`, `fees_included`, `door_min`, `source`, `checked_on`), en `worker/concerts.js` y en el front (`web/src/format.js` `formatPrice`, `render.js`).
- El front solo muestra «+ gastos de gestión» (`priceFeesExtra`), sin importe. No hay campo para el importe de los gastos; hay que añadirlo para «30 € + 3 € gastos».
- Frescura (`PRICE_STALE_AFTER_DAYS = 14`, en `web/src/staleness.js` y `src/ticketing.py`): un precio con `checked_on` 2026-12-04 deja de contar a partir del 2026-12-19.
- `src/ticketing.py` `extract()` solo lee JSON-LD; sin evento devuelve `TicketInfo()` vacío.
- Defecto a corregir: `apply_verification` (~líneas 310-315) reconstruye `price` con `door_min: None`. Con `--write` borraría `door_min` (Talco Madrid 30 €) y el futuro `fees`. Debe conservarlos.
- Fixtures actuales de HFMN (`hfmn_crew*.html`) son sintéticos con JSON-LD.

## Pasos
1. **Modelo `fees` (opcional, mínima ampliación).** `price.fees`: número >= 0 en euros o `null`/ausente = importe desconocido.
   - `src/concerts.py`: `Price.fees: Optional[float] = None`, validado con `_amount(..., optional=True)` como `door_min`.
   - `worker/concerts.js`: normalizar `fees` (inválido => `null`) y devolverlo.
   - `docs/openapi.yaml`: `fees` (number, nullable) en el esquema de precio.
   - `web/src/format.js`: si `fees_included === false` y `fees` es número, `feesText = t("priceFeesAmount", {amount})`; si no, el texto genérico actual.
   - `web/src/locales/{es,en}.json`: `"priceFeesAmount": "+ {{amount}} de gastos"` / `"+ {{amount}} booking fees"`.
2. **Datos (`data/bands/*.json`).** Añadir `price` a los 14 conciertos con solo lo leído en el ticket (navegador, 2026-12-04). `min`=`max`=entrada general sin gastos, `currency` `"EUR"`, `source` = el `ticket_url` del concierto, `checked_on` `"2026-12-04"`. Subir `updated_on` del grupo si no lo está.

   | Grupo | Conciertos | min=max | fees_included | fees | door_min |
   |---|---|---|---|---|---|
   | Lagwagon | Vitoria 16/02, Santiago 17/02, Madrid 20/02 (agotada), Barcelona 21/02 | 30 | false | 3 | null |
   | Talco | Madrid 27/02 | 25 | false | 2 | 30 |
   | Talco | Santiago 12/03, Zaragoza 22/04, Barcelona 23/04 | 25 | false | 2 | null |
   | Ginebras | Pamplona 19/02, Bilbao 20/02, Zaragoza 26/02, Murcia 23/04 | 27.5 | `null` | `null` | null |
   | Ginebras | Madrid 04/03 y 05/03 | 33 | `null` | `null` | null |

   - Packs de Talco Madrid (CD 40 €, vinilo 50 €) no son entrada general: no van en `price`.
   - Ginebras (Universe): el ticket no dice si hay gastos aparte: `fees_included: null`, sin `fees`.
   - Lagwagon Madrid agotada: comprobar si ya tiene `status: "sold_out"`; no cambiarlo si no (no lo pide el ticket), anotar la duda.
   - Identificar cada concierto por `date` + `city` en el JSON, no por posición.
3. **Extractor (`src/ticketing.py`).** Fallback de texto visible, solo para `hfmn_crew` (`detect_provider`; `tickets.hfmncrew.com` ya encaja por sufijo) y solo si el JSON-LD no dio precio:
   - Regex sobre `reader.text`: línea `importe €` + `+ importe € gastos` («30 € + 3 € gastos», «25,00 € + 2,00 € gastos»). Se ignoran líneas con «pack», «cd», «vinilo». `price_min`/`price_max` = menor/mayor importe de entrada.
   - `TicketInfo.fees: Optional[float]`; `fees_included=False` con «+ ... gastos»; «Agotado»/«Sold out» => `availability="sold_out"`.
   - Sin precio en el texto (caso real al hacer `curl`) => `None`, sin avisos engañosos; añadir un `warning` «price not found in static HTML (client-rendered?)» solo para HFMN sin JSON-LD.
   - `cross_check`: sin fecha ni sala da `unverifiable`, y hoy `apply_verification` no escribe precio. Cambio: si es `unverifiable` pero se leyó precio de la URL propia del concierto, escribir `price` sin tocar `ticket_check`. Si el revisor lo ve arriesgado, alternativa: dejarlo solo en el informe.
   - `apply_verification`: conservar `door_min` previo, escribir `fees` desde `info.fees`, y no borrar un precio fresco cuando no se lee precio (ya ocurre; añadir test).
4. **Fixtures sintéticos (`tests/fixtures/ticketing/`)**, con leyenda «SYNTHETIC»:
   - `hfmn_crew_selector.html`: sin JSON-LD, texto «Entrada general 30 € + 3 € gastos» y «Pack con CD 40 € + 3 € gastos» (simula HTML ya renderizado).
   - `hfmn_crew_selector_sold_out.html`: con «Agotado».
   - `hfmn_crew_static.html`: shell sin precio (simula lo que devuelve `curl`: sin «€», sin «gastos», sin JSON-LD).
5. **Tests Python.**
   - Extractores: selector => `price_min=price_max=30.0`, `fees=3.0`, `fees_included=False`, `EUR`; pack ignorado; coma decimal; agotado; shell estático => todo `None` + warning; JSON-LD sigue teniendo prioridad.
   - Apply: `door_min`/`fees` se conservan; con `unverifiable` + precio de selector se escribe `price` (`source`=URL, `checked_on`=hoy); shell estático no borra un precio fresco ni escribe nada.
   - Datos (regresión del ticket): los 14 conciertos de la tabla tienen `price` con `source`==`ticket_url`, `checked_on` 2026-12-04 y `min` esperado; `fees` negativo/no numérico se rechaza; `fees` ausente vale.
6. **Tests JS (`tests-js/`).**
   - `formatPrice` con `fees` (es/en), sin `fees`, y `fees_included:null` (Ginebras) sin `feesText`.
   - Worker: `/api/concerts` expone `price.fees` y normaliza inválidos; los 14 conciertos salen con `price` no nulo.
   - Render: la tarjeta de Lagwagon muestra el precio y no «Precio por confirmar»; un concierto sin `price` (Ginebras Sevilla) sigue mostrándolo.
7. **Documentación.**
   - `data/README.md`: campo `fees`; criterio «precio mínimo de entrada general sin gastos; packs y taquilla fuera de `min`»; nota explícita: HFMN Crew pinta el precio en cliente (selector `…pagina=entradas&item=<id>&siteID=hfmncrew`), el HTML que devuelve `curl`/`--online` no lo contiene y el extractor solo lo lee de HTML renderizado/guardado (`--offline`); los precios de HFMN se mantienen a mano desde navegador y caducan a los 14 días; «Precio por confirmar» solo si la ticketera no publica precio.
   - `CLAUDE.md` (línea BOLO-85): `fees` y el fallback de texto visible. No tocar `VERSION`.
8. **Verificación final.** `python3 -m pytest -q`, `npm test`, `npm run build`.

## Datos de internet
No hace falta `investigador`: los precios vienen verificados en el ticket (navegador, 2026-12-04). Sin red; fixtures sintéticos.

## Riesgos y dudas abiertas
- Caducidad: los precios dejan de mostrarse el 2026-12-19 si nadie los recomprueba. En HFMN no se puede automatizar con `curl`, así que el refresco es manual (o con HTML renderizado). Sugerir ticket de seguimiento (¿ampliar umbral, o renderizado con navegador headless?). Decisión del orquestador; no se cambia el umbral aquí.
- El formato del selector real es una suposición basada en el texto del ticket («30 € + 3 € gastos»); el fixture es sintético y no valida contra HTML real.
- Ginebras: no se sabe si los 27,50 € incluyen gastos (`null`).
- Lagwagon Madrid agotada: precio y etiqueta coexisten; confirmar `status`.
- Talco Madrid: `min` 25 € y `door_min` 30 €; packs no modelados.
- El cambio `unverifiable` + precio altera el comportamiento de BOLO-85.
