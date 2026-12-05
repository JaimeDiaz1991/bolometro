"""Coordinates of the cities where the concerts happen (BOLO-74, standard library only).

The key of a city is its `city` text exactly as it appears in the concerts (for example "Mislata (Valencia)").
"""
import datetime as dt
import json
from pathlib import Path

from src.concerts import DATA_DIR, is_https

DEFAULT_COORDS_FILE = DATA_DIR / "venues-coords.json"
# Spain including the Canary Islands
LAT_RANGE = (27.0, 44.0)
LON_RANGE = (-19.0, 5.0)
MAX_DECIMALS = 4


def _number(value, field, where, limits):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError(f"{where}: {field} must be a number")
    if not limits[0] <= value <= limits[1]:
        raise ValueError(f"{where}: {field} out of range")
    if round(value, MAX_DECIMALS) != value:
        raise ValueError(f"{where}: {field} has more than {MAX_DECIMALS} decimals")


def _text(record, field, where):
    value = record.get(field)
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{where}: {field} is required")


def _entry(record, where, with_venue):
    if not isinstance(record, dict):
        raise ValueError(f"{where}: must be an object")
    _text(record, "city", where)
    if with_venue:
        _text(record, "venue", where)
    _number(record.get("lat"), "lat", where, LAT_RANGE)
    _number(record.get("lon"), "lon", where, LON_RANGE)
    if not is_https(record.get("source")):
        raise ValueError(f"{where}: source must be an https URL")


def validate_venue_coords(data):
    """Raises ValueError if the document is not valid."""
    if not isinstance(data, dict):
        raise ValueError("venues-coords: the root must be an object")
    try:
        dt.date.fromisoformat(data.get("updated_on"))
    except (TypeError, ValueError):
        raise ValueError("venues-coords: updated_on must be YYYY-MM-DD") from None
    cities = data.get("cities")
    if not isinstance(cities, list):
        raise ValueError("venues-coords: cities must be a list")
    seen = set()
    for i, record in enumerate(cities):
        _entry(record, f"cities[{i}]", False)
        if record["city"] in seen:
            raise ValueError(f"cities[{i}]: duplicate city {record['city']}")
        seen.add(record["city"])
    venues = data.get("venues", [])
    if not isinstance(venues, list):
        raise ValueError("venues-coords: venues must be a list")
    pairs = set()
    for i, record in enumerate(venues):
        _entry(record, f"venues[{i}]", True)
        if record["city"] not in seen:
            raise ValueError(f"venues[{i}]: city {record['city']} has no entry in cities")
        key = (record["city"], record["venue"])
        if key in pairs:
            raise ValueError(f"venues[{i}]: duplicate venue")
        pairs.add(key)


def load_venue_coords(path=DEFAULT_COORDS_FILE):
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    validate_venue_coords(data)
    return data


def missing_cities(data, bands):
    """Cities of the concerts without coordinates, sorted."""
    known = {c["city"] for c in data["cities"]}
    used = {c["city"] for b in bands for c in b.get("concerts", [])}
    return sorted(used - known)
