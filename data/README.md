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
- Concierto: `date` (AAAA-MM-DD), `time` (HH:MM o `null`), `city`, `venue`, `ticket_url` (o `null`), `source`
  (URL de donde sale el dato) y `checked_on` (AAAA-MM-DD, fecha en que se comprobó).

Cada registro debe llevar su fuente (URL) y la fecha en que se comprobó. Todas las URLs (`source`, `sources[]` y
`ticket_url`) deben ser `https://` (`ticket_url` puede ser `null`); `python3 -m pytest -q` lo valida.
