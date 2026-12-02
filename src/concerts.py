"""Modelo y validación de los datos de conciertos de data/*.json (solo biblioteca estándar).

El filtrado y la presentación viven en el Worker (worker/) y en el front (web/src/); aquí solo se
comprueba que los JSON que deja el investigador son válidos, para que el CI lo vigile.
"""
# `import datetime as dt` para que el campo `date` no se confunda con datetime.date
import datetime as dt
import json
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

REQUIRED_FIELDS = ("date", "city", "venue", "source", "checked_on")

DATE_PATTERN = re.compile(r"\d{4}-\d{2}-\d{2}")
TIME_PATTERN = re.compile(r"([01]\d|2[0-3]):[0-5]\d")


@dataclass(frozen=True)
class Concert:
    date: dt.date
    city: str
    venue: str
    ticket_url: Optional[str]
    source: str
    checked_on: dt.date
    time: Optional[str] = None


def is_https(url):
    return isinstance(url, str) and url.startswith("https://")


def _iso_date(value, field, position):
    if not isinstance(value, str) or not DATE_PATTERN.fullmatch(value):
        raise ValueError(f"Concierto {position}: '{field}' no es una fecha ISO AAAA-MM-DD: {value!r}")
    try:
        return dt.date.fromisoformat(value)
    except ValueError:
        raise ValueError(f"Concierto {position}: '{field}' no es una fecha válida: {value!r}") from None


def _concert_from_dict(record, position):
    if not isinstance(record, dict):
        raise ValueError(f"Concierto {position}: debe ser un objeto JSON, no {type(record).__name__}")
    for field in REQUIRED_FIELDS:
        if not record.get(field):
            raise ValueError(f"Concierto {position}: falta el campo obligatorio '{field}'")
    for field in ("city", "venue"):
        if not isinstance(record[field], str):
            raise ValueError(f"Concierto {position}: '{field}' debe ser texto: {record[field]!r}")

    time = record.get("time") or None
    if time is not None and not (isinstance(time, str) and TIME_PATTERN.fullmatch(time)):
        raise ValueError(f"Concierto {position}: 'time' debe ser HH:MM o null: {time!r}")

    ticket_url = record.get("ticket_url") or None
    if ticket_url is not None and not is_https(ticket_url):
        raise ValueError(f"Concierto {position}: 'ticket_url' debe ser https:// o null: {ticket_url!r}")
    if not is_https(record["source"]):
        raise ValueError(f"Concierto {position}: 'source' debe ser una URL https://: {record['source']!r}")

    return Concert(
        date=_iso_date(record["date"], "date", position),
        city=record["city"],
        venue=record["venue"],
        ticket_url=ticket_url,
        source=record["source"],
        checked_on=_iso_date(record["checked_on"], "checked_on", position),
        time=time,
    )


def load_concerts(path):
    """Lee y valida el JSON de datos. Devuelve (metadatos sin 'concerts', lista de Concert)."""
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError(f"{path}: el JSON de nivel superior debe ser un objeto, no {type(data).__name__}")
    sources = data.get("sources", [])
    if not isinstance(sources, list) or not all(isinstance(s, str) for s in sources):
        raise ValueError(f"{path}: 'sources' debe ser una lista de cadenas: {sources!r}")
    insecure = [s for s in sources if not is_https(s)]
    if insecure:
        raise ValueError(f"{path}: todas las 'sources' deben ser https://: {insecure!r}")
    records = data.get("concerts")
    if not isinstance(records, list):
        raise ValueError(f"{path}: falta la lista 'concerts'")
    metadata = {k: v for k, v in data.items() if k != "concerts"}
    concerts = [_concert_from_dict(r, i + 1) for i, r in enumerate(records)]
    return metadata, concerts
