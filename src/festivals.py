"""Festivals as their own entity (BOLO-80): `data/festivals.json` and its validation."""
import datetime as dt
import json
from dataclasses import dataclass
from typing import Optional

from src.concerts import DATA_DIR, SLUG_PATTERN, is_https

DEFAULT_FESTIVALS_FILE = DATA_DIR / "festivals.json"
CURRENCIES = ("EUR",)


@dataclass(frozen=True)
class Festival:
    slug: str
    name: str
    city: str
    venue: str
    start_date: dt.date
    end_date: dt.date
    website: str
    checked_on: dt.date
    sources: tuple
    pass_url: Optional[str] = None
    pass_price: Optional[dict] = None
    day_tickets_url: Optional[str] = None


def _text(record, field, where):
    value = record.get(field)
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{where}: '{field}' is required")
    return value.strip()


def _date(record, field, where):
    try:
        return dt.date.fromisoformat(str(record.get(field)))
    except ValueError:
        raise ValueError(f"{where}: '{field}' must be an ISO date: {record.get(field)!r}") from None


def _https(value, field, where):
    if not is_https(value):
        raise ValueError(f"{where}: '{field}' must be https://: {value!r}")
    return value


def _festival(record, position):
    where = f"Festival {position}"
    if not isinstance(record, dict):
        raise ValueError(f"{where}: must be a JSON object")
    slug = record.get("slug")
    if not isinstance(slug, str) or not SLUG_PATTERN.fullmatch(slug):
        raise ValueError(f"{where}: 'slug' must be kebab-case: {slug!r}")
    start, end = _date(record, "start_date", where), _date(record, "end_date", where)
    if start > end:
        raise ValueError(f"{where}: 'start_date' is after 'end_date'")
    sources = record.get("sources")
    if not isinstance(sources, list) or not sources:
        raise ValueError(f"{where}: 'sources' must be a non-empty list")
    for s in sources:
        _https(s, "sources", where)
    pass_url = pass_price = None
    abono = record.get("pass")
    if abono is not None:
        if not isinstance(abono, dict):
            raise ValueError(f"{where}: 'pass' must be an object")
        pass_url = _https(abono.get("url"), "pass.url", where)
        pass_price = abono.get("price")
        if pass_price is not None:
            amount = pass_price.get("amount") if isinstance(pass_price, dict) else None
            if isinstance(amount, bool) or not isinstance(amount, (int, float)) or amount < 0 \
                    or pass_price.get("currency") not in CURRENCIES:
                raise ValueError(f"{where}: 'pass.price' needs a non-negative amount and a currency in {CURRENCIES}")
    day_url = record.get("day_tickets_url")
    if day_url is not None:
        _https(day_url, "day_tickets_url", where)
    return Festival(
        slug=slug, name=_text(record, "name", where), city=_text(record, "city", where),
        venue=_text(record, "venue", where), start_date=start, end_date=end,
        website=_https(record.get("website"), "website", where),
        checked_on=_date(record, "checked_on", where), sources=tuple(sources),
        pass_url=pass_url, pass_price=pass_price, day_tickets_url=day_url,
    )


def validate_festivals(data):
    """Validates the `{"festivals": [...]}` document and returns the list of Festival."""
    records = data.get("festivals") if isinstance(data, dict) else None
    if not isinstance(records, list):
        raise ValueError("festivals: missing the 'festivals' list")
    festivals = [_festival(r, i + 1) for i, r in enumerate(records)]
    seen = set()
    for f in festivals:
        if f.slug in seen:
            raise ValueError(f"duplicate festival slug: {f.slug}")
        seen.add(f.slug)
    return festivals


def load_festivals(path=DEFAULT_FESTIVALS_FILE):
    return validate_festivals(json.loads(path.read_text(encoding="utf-8")))


def check_festival_refs(concerts, festivals):
    """Every concert `festival` exists and the concert date falls inside the festival range."""
    by_slug = {f.slug: f for f in festivals}
    for c in concerts:
        if c.festival is None:
            continue
        f = by_slug.get(c.festival)
        if f is None:
            raise ValueError(f"unknown festival {c.festival!r} in the concert of {c.date}")
        if not f.start_date <= c.date <= f.end_date:
            raise ValueError(f"concert of {c.date} is outside the range of festival {c.festival!r}")
