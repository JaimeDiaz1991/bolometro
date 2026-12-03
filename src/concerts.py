"""Model and validation of the concert data in data/*.json (standard library only).

Filtering and presentation live in the Worker (worker/) and in the front (web/src/); here we only
check that the JSON files left by the researcher are valid, so the CI keeps watch.
"""
# `import datetime as dt` so the `date` field is not confused with datetime.date
import datetime as dt
import json
import math
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

REQUIRED_FIELDS = ("date", "city", "venue", "source", "checked_on")

STATUSES = ("sold_out", "cancelled", "postponed", "free")

CURRENCIES = ("EUR",)

DATE_PATTERN = re.compile(r"\d{4}-\d{2}-\d{2}")
TIME_PATTERN = re.compile(r"([01]\d|2[0-3]):[0-5]\d")


@dataclass(frozen=True)
class Price:
    min: float  # advance price (or the "from" price when max is None)
    max: Optional[float]  # None = "from"; equal to min = single price
    currency: str
    fees_included: Optional[bool]  # None = the source does not say
    door_min: Optional[float]  # box office price, if the source distinguishes it
    source: str
    checked_on: dt.date


@dataclass(frozen=True)
class Concert:
    date: dt.date
    city: str
    venue: str
    ticket_url: Optional[str]
    source: str
    checked_on: dt.date
    time: Optional[str] = None  # start of the concert
    doors: Optional[str] = None  # doors opening
    status: Optional[str] = None  # one of STATUSES, or None (normal)
    price: Optional[Price] = None  # None = unknown


def is_https(url):
    return isinstance(url, str) and url.startswith("https://")


def _iso_date(value, field, position):
    if not isinstance(value, str) or not DATE_PATTERN.fullmatch(value):
        raise ValueError(f"Concert {position}: '{field}' is not an ISO YYYY-MM-DD date: {value!r}")
    try:
        return dt.date.fromisoformat(value)
    except ValueError:
        raise ValueError(f"Concert {position}: '{field}' is not a valid date: {value!r}") from None


def _optional_time(record, field, position):
    """HH:MM or None (missing, null or empty string)."""
    value = record.get(field) or None
    if value is not None and not (isinstance(value, str) and TIME_PATTERN.fullmatch(value)):
        raise ValueError(f"Concert {position}: '{field}' must be HH:MM or null: {value!r}")
    return value


def _optional_status(record, position):
    """One of STATUSES or None (missing, null or empty string)."""
    value = record.get("status")
    if value is None or value == "":
        return None
    if not isinstance(value, str) or value not in STATUSES:
        raise ValueError(f"Concert {position}: 'status' must be one of {', '.join(STATUSES)} or null: {value!r}")
    return value


def _amount(value, field, position, optional=False):
    """Non-negative finite number (not bool); None only if `optional`."""
    if value is None and optional:
        return None
    ok = isinstance(value, (int, float)) and not isinstance(value, bool)
    if not ok or math.isnan(value) or math.isinf(value) or value < 0:
        raise ValueError(f"Concert {position}: 'price.{field}' must be a number >= 0: {value!r}")
    return value


def _optional_price(record, position):
    """A Price or None (missing, null or empty string)."""
    value = record.get("price")
    if value is None or value == "":
        return None
    if not isinstance(value, dict):
        raise ValueError(f"Concert {position}: 'price' must be an object or null: {value!r}")
    for field in ("min", "source", "checked_on"):
        if value.get(field) is None:
            raise ValueError(f"Concert {position}: 'price' is missing '{field}'")
    low = _amount(value["min"], "min", position)
    high = _amount(value.get("max"), "max", position, optional=True)
    if high is not None and high < low:
        raise ValueError(f"Concert {position}: 'price.max' must be >= 'price.min': {high!r}")
    currency = value.get("currency", "EUR")
    if currency not in CURRENCIES:
        raise ValueError(f"Concert {position}: 'price.currency' must be one of {', '.join(CURRENCIES)}: {currency!r}")
    fees = value.get("fees_included")
    if fees is not None and not isinstance(fees, bool):
        raise ValueError(f"Concert {position}: 'price.fees_included' must be true, false or null: {fees!r}")
    if not is_https(value["source"]):
        raise ValueError(f"Concert {position}: 'price.source' must be an https:// URL: {value['source']!r}")
    return Price(
        min=low, max=high, currency=currency, fees_included=fees,
        door_min=_amount(value.get("door_min"), "door_min", position, optional=True),
        source=value["source"],
        checked_on=_iso_date(value["checked_on"], "price.checked_on", position),
    )


def _concert_from_dict(record, position):
    if not isinstance(record, dict):
        raise ValueError(f"Concert {position}: must be a JSON object, not {type(record).__name__}")
    for field in REQUIRED_FIELDS:
        if not record.get(field):
            raise ValueError(f"Concert {position}: missing required field '{field}'")
    for field in ("city", "venue"):
        if not isinstance(record[field], str):
            raise ValueError(f"Concert {position}: '{field}' must be text: {record[field]!r}")

    time = _optional_time(record, "time", position)
    doors = _optional_time(record, "doors", position)

    ticket_url = record.get("ticket_url") or None
    if ticket_url is not None and not is_https(ticket_url):
        raise ValueError(f"Concert {position}: 'ticket_url' must be https:// or null: {ticket_url!r}")
    if not is_https(record["source"]):
        raise ValueError(f"Concert {position}: 'source' must be an https:// URL: {record['source']!r}")

    return Concert(
        date=_iso_date(record["date"], "date", position),
        city=record["city"],
        venue=record["venue"],
        ticket_url=ticket_url,
        source=record["source"],
        checked_on=_iso_date(record["checked_on"], "checked_on", position),
        time=time,
        doors=doors,
        status=_optional_status(record, position),
        price=_optional_price(record, position),
    )


def load_concerts(path):
    """Reads and validates the data JSON. Returns (metadata without 'concerts', list of Concert)."""
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError(f"{path}: the top-level JSON must be an object, not {type(data).__name__}")
    sources = data.get("sources", [])
    if not isinstance(sources, list) or not all(isinstance(s, str) for s in sources):
        raise ValueError(f"{path}: 'sources' must be a list of strings: {sources!r}")
    insecure = [s for s in sources if not is_https(s)]
    if insecure:
        raise ValueError(f"{path}: every 'sources' entry must be https://: {insecure!r}")
    records = data.get("concerts")
    if not isinstance(records, list):
        raise ValueError(f"{path}: missing the 'concerts' list")
    metadata = {k: v for k, v in data.items() if k != "concerts"}
    concerts = [_concert_from_dict(r, i + 1) for i, r in enumerate(records)]
    return metadata, concerts
