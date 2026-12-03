# Plan BOLO-18: estados del concierto (agotado, cancelado, aplazado, gratis)

## Objetivo
Campo opcional `status` por concierto en `data/*.json` (validado en `src/`), expuesto por la API y mostrado en la web con etiqueta de texto accesible, ocultando o degradando el botón de entradas según el estado.

## Decisiones
- Nombre del campo: `status` (no `estado`). Las claves de datos/API/código van en inglés (`tests/test_concerts.py::test_real_data_uses_english_keys` y `tests-js/english-code.test.js`). El ticket dice `estado`; se documenta en `data/README.md`.
- Valores cerrados (snake_case, en inglés): `sold_out`, `cancelled`, `postponed`, `free`. Ausente, `null` o `""` equivale a "sin estado" (normal).
- Comportamiento del enlace de entradas:
  - `cancelled`, `postponed`: no se muestra botón de entradas (ni en la lista ni en el detalle del calendario), aunque exista `ticket_url`.
  - `sold_out`: se muestra un enlace secundario (clase `tickets secondary`, atenuado por borde/estilo, no solo color) con texto «Entradas agotadas» (`ticketsSoldOut`); sigue enlazando a `ticket_url` por si hay reventa o lista de espera. Si no hay `ticket_url`, no se muestra nada.
  - `free`: se muestra la etiqueta «Gratis»; el botón de entradas se mantiene si hay `ticket_url` (puede ser registro).
- Etiqueta: `<span class="status status-<valor>">` con texto visible, dentro del bloque de detalles. Cancelado/aplazado: además se añade la clase `concert--off` (tachado suave de la sala o atenuado, sin depender solo del color) y un `aria-label` no hace falta, porque el texto es visible y lo lee el lector de pantalla.
- Un concierto cancelado/aplazado NO es «Próximo» (`isNext`) ni cuenta atrás: se salta en `nextDate`. Sigue apareciendo en lista y calendario.
- `.ics` y Google Calendar: no se genera "Añadir al calendario" para `cancelled` (evita guardar un evento que no ocurre); para `postponed` tampoco (fecha no válida). Sí para `sold_out` y `free`.
- Compartir: se mantiene en todos los estados.

## Claves i18n (es / en), en `web/src/locales/{es,en}.json`
| clave | es | en |
|---|---|---|
| `statusSoldOut` | Agotado | Sold out |
| `statusCancelled` | Cancelado | Cancelled |
| `statusPostponed` | Aplazado | Postponed |
| `statusFree` | Gratis | Free |
| `ticketsSoldOut` | Entradas agotadas | Tickets sold out |

El mapa valor -> clave vive en `web/src/view.js` (`STATUS_KEYS`), no se construyen claves por concatenación.

## Pasos
1. `src/concerts.py`: constante `STATUSES = ("sold_out", "cancelled", "postponed", "free")`; campo `status: Optional[str] = None` en `Concert`; función `_optional_status` (vacío/`null` -> `None`; otro tipo o valor fuera de lista -> `ValueError` con el campo y los valores permitidos). Verificable: tests Python.
2. `tests/test_concerts.py`: añadir `"status"` a `CONCERT_KEYS`; tests: cada valor válido carga; ausente/`null`/`""` -> `None`; valor desconocido (`"agotado"`, `"SOLD_OUT"`), número y lista -> `ValueError`.
3. `worker/concerts.js`: exportar `STATUSES` y `normalizeStatus(v)` (valor de la lista o `null`); `concertsResponse` añade `status: normalizeStatus(c.status)` a cada concierto (siempre presente, `null` por defecto, como `time`/`doors`). Valores desconocidos se saneán a `null` (no se propaga basura).
4. `tests-js/concerts.test.js` y `tests-js/worker.test.js`: la API expone `status` para cada valor válido; `null` si falta; valor desconocido -> `null`; el filtro `upcoming` y el orden no cambian; el `ticket_url` se sigue exponiendo igual (la decisión de ocultar es del front).
5. `web/src/view.js`: `toViewModel` añade `status` (saneado contra la lista, si no `null`), `statusLabel` (texto traducido con `t(..., { lng: locale })`) y `nextDate`/`isNext` ignoran `cancelled`/`postponed`. `ticketUrl` queda tal cual; nueva función pura exportada `ticketAction(concert)` -> `null | { kind: "buy" | "soldOut", url }` que centraliza la regla de botones (la usan lista y calendario).
6. `web/src/render.js`: en `concertItem` pintar la etiqueta `.status` en `.labels` (junto a «Próximo»; crear `.labels` si no existe), clase `concert--off` en cancelado/aplazado, y botón de entradas vía `ticketAction`. Omitir `calendarActions` para `cancelled`/`postponed`. Solo `createElement`/`textContent`.
7. `web/src/calendar-render.js`: `detailItem` usa `ticketAction` y muestra la etiqueta de estado; sin `innerHTML`.
8. `web/src/styles.css`: `.status` (pill con borde y texto, contraste AA en tema claro y oscuro con las variables existentes; revisar `tests-js/theme-contrast.test.js`), `.status-cancelled`/`.status-postponed` con borde discontinuo o icono de texto además del color, `.tickets.secondary` (fondo transparente, borde punteado, `font-weight` normal), `.concert--off .place` con `text-decoration: line-through` solo para cancelado. Objetivos táctiles >= 44px como el resto.
9. Locales es/en con las claves de la tabla. `tests-js/i18n.test.js` ya debería exigir paridad de claves.
10. `data/README.md`: documentar `status` y valores. NO añadir `status` a `data/concerts-itaca-band.json` (no hay datos reales que lo justifiquen; el campo es opcional).
11. `CLAUDE.md`/docs: nada que cambiar salvo, si se quiere, la mención del campo en `data/README.md`.

## Tests que demuestran que funciona
- Python (`python3 -m pytest -q`): validación de `status` (válidos, vacíos, inválidos de varios tipos), claves permitidas en datos reales.
- Worker (`tests-js/concerts.test.js`, `tests-js/worker.test.js`): `status` en la respuesta de `/api/concerts` con los 4 valores, `null` por defecto y saneado de valores desconocidos.
- Front (`tests-js/view.test.js`, `tests-js/render.test.js`, `tests-js/calendar-render.test.js`, `tests-js/i18n.test.js`):
  - view model: `status`, `statusLabel` es/en, `isNext` salta cancelados/aplazados, `ticketAction` para cada estado con y sin URL.
  - render: etiqueta con texto visible por cada estado; cancelado/aplazado sin `a.tickets` aunque haya `ticketUrl`; agotado con `a.tickets.secondary` y texto «Entradas agotadas»; gratis con etiqueta y botón; sin estado igual que hoy (regresión); sin «Añadir al calendario» en cancelado/aplazado.
  - calendario: mismas reglas en el detalle del día.
  - i18n: las 5 claves existen en es y en.
  - Sin `innerHTML` con datos (los tests existentes de seguridad deben seguir pasando).
- `npm test` y `npm run build` completos al final.

## Datos reales
No hacen falta; no interviene el `investigador`.

## Riesgos y dudas abiertas
- Ticket dice `estado` y el repo exige claves en inglés: se usa `status`. Si se quiere `estado`, habría que relajar `english-code.test.js` y `CONCERT_KEYS`.
- Ocultar «Añadir al calendario» en cancelado/aplazado es decisión nuestra (no está en los criterios); fácil de revertir si el revisor lo discute.
- `free` mantiene el botón de entradas; si la fuente no tiene URL, solo etiqueta.
- Excluir cancelados de «Próximo» cambia la cuenta atrás; cubrir con test para no regresar el caso sin estado.
- Contraste de las nuevas etiquetas en modo oscuro: validar con `theme-contrast.test.js` (añadir pares nuevos si usa colores nuevos; preferible reutilizar variables).
- Sin datos reales con estado, la funcionalidad solo queda demostrada por tests/fixtures.
