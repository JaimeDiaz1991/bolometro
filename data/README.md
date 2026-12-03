# Datos

Aquí viven los datos de conciertos que recopila el agente `investigador` (JSON versionado en git), uno por artista:
`concerts-<artista>.json`. Las claves van en inglés (snake_case); `python3 -m pytest -q` rechaza cualquier otra.

```json
{
  "artist": "Itaca Band",
  "updated_on": "2026-12-02",
  "sources": ["https://itacaband.com/conciertos/"],
  "concerts": [
    {
      "date": "2027-03-13",
      "time": "21:00",
      "doors": "20:00",
      "city": "Zaragoza",
      "venue": "Sala López",
      "ticket_url": "https://woutick.com/es/entradas/itaca-en-zaragoza-sala-lopez",
      "source": "https://itacaband.com/event/itaca-band-en-zaragoza-sala-lopez/",
      "checked_on": "2026-12-02"
    }
  ]
}
```

- Raíz: `artist`, `updated_on` (AAAA-MM-DD), `sources` (lista de URLs) y `concerts`.
- Concierto: `date` (AAAA-MM-DD), `time` (HH:MM o `null`), `doors` (HH:MM o `null`, opcional), `city`, `venue`, `ticket_url` (o `null`), `source`
  (URL de donde sale el dato) y `checked_on` (AAAA-MM-DD, fecha en que se comprobó).

- `status` (opcional): estado del concierto. Valores cerrados: `sold_out` (agotado), `cancelled` (cancelado), `postponed` (aplazado)
  y `free` (gratis). Ausente, `null` o `""` significa sin estado (normal). Cualquier otro valor lo rechaza `python3 -m pytest -q`.
  La API lo expone siempre (`null` si no hay) y la web muestra una etiqueta de texto; en `cancelled` y `postponed` no hay botón de entradas.

- `price` (opcional): precio de las entradas. Ausente, `null` o `""` = desconocido (la web muestra «Precio por confirmar»).
  Objeto con `min` (número >= 0, euros, obligatorio), `max` (número >= `min` o `null`/ausente: `max` ausente se muestra como
  «desde», `max` igual a `min` como precio único), `currency` (solo `"EUR"`), `fees_included` (`true`, `false` o `null` si la
  fuente no lo dice), `door_min` (precio en taquilla si la fuente lo distingue, o `null`), `source` (URL `https://` donde se
  leyó el precio) y `checked_on` (AAAA-MM-DD). `min`/`max` son el precio anticipado; los importes son números JSON, no texto.
  No se inventa ni se estima: si la página de venta no muestra el precio, no se pone `price`. `status: "free"` no necesita `price`.
  `python3 -m pytest -q` rechaza importes negativos o no numéricos, `max < min`, otras monedas y URLs no `https://`.
  Ejemplo: `"price": {"min": 18, "max": 25, "currency": "EUR", "fees_included": false, "door_min": 22, "source": "https://...", "checked_on": "2026-12-03"}`

Cada registro debe llevar su fuente (URL) y la fecha en que se comprobó. Todas las URLs (`source`, `sources[]` y
`ticket_url`) deben ser `https://` (`ticket_url` puede ser `null`); `python3 -m pytest -q` lo valida.

## Horas

- `time`: hora de **comienzo** del concierto, `HH:MM` en 24 h y hora local de España, o `null` si no se conoce.
- `doors`: hora de **apertura de puertas**, mismo formato, o `null` (campo opcional).
- Solo se guarda lo leído en una fuente; si no aparece, `null`. No se exige `doors <= time` (lo comprueba un test sobre los datos reales, no el validador).
- Si la hora procede de una URL distinta de `source` y `ticket_url`, se añade a `sources[]` y se pone en `source`.
  Si procede de `ticket_url` (woutick, ticketvip), basta con ella.

`checked_on` se publica en `GET /api/concerts` y alimenta el aviso «Comprobado hace N semanas» de la web cuando supera `STALE_AFTER_DAYS` (14 días, en `web/src/staleness.js`).
