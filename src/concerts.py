"""Model and validation of the data in data/ (styles.json and bands/<slug>.json) (standard library only).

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
from urllib.parse import urlparse

from src.ticketing import unwrap_affiliate

REQUIRED_FIELDS = ("date", "city", "venue", "source", "checked_on")

# confirmed = explicitly confirmed after a doubt; venue_changed = new venue (see `previous_venue`)
STATUSES = ("confirmed", "sold_out", "cancelled", "postponed", "venue_changed", "free")

# What a history entry can record (BOLO-75)
HISTORY_CHANGES = ("status", "date", "venue", "time", "ticket_url", "on_sale", "presale", "channel")
HISTORY_MAX = 10

CURRENCIES = ("EUR",)

# Result of the automatic check of the tickets link (see src/ticketing.py)
TICKET_CHECK_STATES = ("ok", "broken", "mismatch")
# Availability read by the monitor (BOLO-145); cancelled/postponed go to `status`
TICKET_CHECK_AVAILABILITIES = ("on_sale", "limited", "not_on_sale_yet", "sold_out")

# Why a concert has no tickets link (BOLO-102): not on sale yet, no official seller, free entry, tickets only at the door
TICKET_NOTES = ("not_on_sale_yet", "no_official_seller", "free", "door_only")

# Sale data (BOLO-144)
PRESALE_KINDS = ("artist", "fan_club", "promoter", "venue", "bank", "ticketer", "other")
CHANNEL_KINDS = ("ticketer", "venue_web", "box_office", "promoter", "other")
SALE_LIST_MAX = 6
LIMIT_PER_PERSON_MAX = 20

SLUG_PATTERN = re.compile(r"[a-z0-9]+(-[a-z0-9]+)*")
DATA_DIR = Path(__file__).resolve().parent.parent / "data"
DEFAULT_STYLES_FILE = DATA_DIR / "styles.json"

DATE_PATTERN = re.compile(r"\d{4}-\d{2}-\d{2}")
TIME_PATTERN = re.compile(r"([01]\d|2[0-3]):[0-5]\d")
DATETIME_PATTERN = re.compile(r"\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d")


@dataclass(frozen=True)
class Price:
    min: float  # advance price (or the "from" price when max is None)
    max: Optional[float]  # None = "from"; equal to min = single price
    currency: str
    fees_included: Optional[bool]  # None = the source does not say
    door_min: Optional[float]  # box office price, if the source distinguishes it
    source: str
    checked_on: dt.date
    fees: Optional[float] = None  # booking fees in EUR when charged apart and the source gives the amount


@dataclass(frozen=True)
class TicketCheck:
    state: str  # one of TICKET_CHECK_STATES
    checked_on: dt.date
    source: str  # https URL that was checked
    availability: Optional[str] = None  # one of TICKET_CHECK_AVAILABILITIES, None = unknown


@dataclass(frozen=True)
class HistoryEntry:
    on: dt.date  # day the change was detected
    change: str  # one of HISTORY_CHANGES
    from_value: Optional[str]  # previous value as plain text (None = there was none)
    to: Optional[str]  # new value as plain text (None = removed)


@dataclass(frozen=True)
class Presale:
    name: str
    kind: str  # one of PRESALE_KINDS
    starts_at: str  # YYYY-MM-DDTHH:MM, Madrid time
    url: str
    ends_at: Optional[str] = None
    registration_url: Optional[str] = None  # registration_url and registration_ends_at go together
    registration_ends_at: Optional[str] = None
    code_required: Optional[bool] = None
    limit_per_person: Optional[int] = None


@dataclass(frozen=True)
class Channel:
    kind: str  # one of CHANNEL_KINDS
    name: str
    url: Optional[str]  # None = no web page (e.g. box office)
    note: Optional[str] = None


@dataclass(frozen=True)
class Resale:
    name: str
    url: str  # official resale only


@dataclass(frozen=True)
class Sale:
    source: str
    checked_on: dt.date
    on_sale_at: Optional[str] = None  # general sale, YYYY-MM-DDTHH:MM Madrid time
    limit_per_person: Optional[int] = None
    price_may_vary: Optional[bool] = None
    presales: tuple = ()  # Presale items
    channels: tuple = ()  # Channel items
    resale: Optional[Resale] = None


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
    confirmed_by: tuple = ()  # extra https URLs that confirm the concert (other hosts)
    ticket_check: Optional[TicketCheck] = None  # None = link not verified
    notes: Optional[str] = None  # editorial note shown in the UI (max 200 chars, no HTML)
    date_end: Optional[dt.date] = None  # last day of a multi-day event (festival); `date` is the first day
    area: Optional[str] = None  # province / metropolitan area the city filter groups by (default: city)
    date_confirmed: bool = True  # False = the performance day inside date..date_end is not confirmed
    ticket_note: Optional[str] = None  # one of TICKET_NOTES: why there is no ticket_url (never together with it)
    previous_venue: Optional[str] = None  # old venue; only with status "venue_changed"
    history: tuple = ()  # HistoryEntry items, most recent first (max HISTORY_MAX)
    festival: Optional[str] = None  # slug in data/festivals.json (BOLO-80)
    sale: Optional[Sale] = None  # how and when the tickets are sold (BOLO-144)
    announced_on: Optional[dt.date] = None  # day the concert was first seen announced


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


NOTES_MAX_LENGTH = 200


def _date_range(record, date, position):
    """(date_end, date_confirmed). date_end must be after `date`; date_confirmed=false needs a date_end."""
    end = record.get("date_end")
    if end is not None:
        end = _iso_date(end, "date_end", position)
        if end <= date:
            raise ValueError(f"Concert {position}: 'date_end' must be after 'date': {end} <= {date}")
    confirmed = record.get("date_confirmed", True)
    if not isinstance(confirmed, bool):
        raise ValueError(f"Concert {position}: 'date_confirmed' must be true or false: {confirmed!r}")
    if not confirmed and end is None:
        raise ValueError(f"Concert {position}: 'date_confirmed': false needs a 'date_end' (the range of possible days)")
    return end, confirmed


def _optional_notes(record, position):
    """Stripped text (1..200 chars, no < or >) or None (missing or null)."""
    value = record.get("notes")
    if value is None:
        return None
    if not isinstance(value, str):
        raise ValueError(f"Concert {position}: 'notes' must be text or null: {value!r}")
    text = value.strip()
    if not text:
        raise ValueError(f"Concert {position}: 'notes' must not be empty")
    if len(text) > NOTES_MAX_LENGTH:
        raise ValueError(f"Concert {position}: 'notes' must be at most {NOTES_MAX_LENGTH} characters")
    if "<" in text or ">" in text:
        raise ValueError(f"Concert {position}: 'notes' must not contain HTML (< or >)")
    return text


def _optional_previous_venue(record, venue, status, position):
    """Stripped plain text (1..100 chars) or None. Only with status venue_changed and different from venue."""
    value = record.get("previous_venue")
    if value is None:
        return None
    if not isinstance(value, str):
        raise ValueError(f"Concert {position}: 'previous_venue' must be text or null: {value!r}")
    text = value.strip()
    if not text or len(text) > 100 or re.search(r"[<>()\[\]]", text):
        raise ValueError(
            f"Concert {position}: 'previous_venue' must be 1-100 chars of plain text, without parentheses, brackets or HTML: {value!r}")
    if status != "venue_changed":
        raise ValueError(f"Concert {position}: 'previous_venue' is only valid with status 'venue_changed'")
    if text == venue:
        raise ValueError(f"Concert {position}: 'previous_venue' must differ from 'venue': {text!r}")
    return text


def _history_text(value, field, position, index):
    if value is None:
        return None
    if not isinstance(value, str) or not value.strip() or len(value) > 100 or "<" in value or ">" in value:
        raise ValueError(
            f"Concert {position}: 'history' entry {index}: '{field}' must be plain text of 1-100 chars (no < or >) or null: {value!r}")
    return value


def _optional_history(record, position):
    """Tuple of HistoryEntry, most recent first, max HISTORY_MAX (missing or null = ())."""
    value = record.get("history")
    if value is None:
        return ()
    if not isinstance(value, list) or len(value) > HISTORY_MAX:
        raise ValueError(f"Concert {position}: 'history' must be a list of at most {HISTORY_MAX} entries")
    entries = []
    for index, item in enumerate(value, start=1):
        if not isinstance(item, dict):
            raise ValueError(f"Concert {position}: 'history' entry {index} must be an object: {item!r}")
        if item.get("change") not in HISTORY_CHANGES:
            raise ValueError(
                f"Concert {position}: 'history' entry {index}: 'change' must be one of {', '.join(HISTORY_CHANGES)}: {item.get('change')!r}")
        if "from" not in item or "to" not in item:
            raise ValueError(f"Concert {position}: 'history' entry {index} needs 'from' and 'to' (null if none)")
        entries.append(HistoryEntry(
            on=_iso_date(item.get("on"), f"history[{index}].on", position),
            change=item["change"],
            from_value=_history_text(item["from"], "from", position, index),
            to=_history_text(item["to"], "to", position, index),
        ))
    if any(a.on < b.on for a, b in zip(entries, entries[1:])):
        raise ValueError(f"Concert {position}: 'history' must be sorted most recent first")
    return tuple(entries)


def _optional_ticket_note(record, ticket_url, position):
    """One of TICKET_NOTES or None (missing or null). Incompatible with a ticket_url."""
    value = record.get("ticket_note")
    if value is None:
        return None
    if not isinstance(value, str) or value not in TICKET_NOTES:
        raise ValueError(f"Concert {position}: 'ticket_note' must be one of {', '.join(TICKET_NOTES)} or null: {value!r}")
    if ticket_url is not None:
        raise ValueError(f"Concert {position}: 'ticket_note' only makes sense without 'ticket_url' (they are incoherent together)")
    return value


def _sale_error(position, message):
    return ValueError(f"Concert {position}: 'sale': {message}")


def _sale_datetime(value, field, position):
    if not isinstance(value, str) or not DATETIME_PATTERN.fullmatch(value):
        raise _sale_error(position, f"'{field}' must be YYYY-MM-DDTHH:MM or null: {value!r}")
    try:
        dt.date.fromisoformat(value[:10])
    except ValueError:
        raise _sale_error(position, f"'{field}' is not a valid date: {value!r}") from None
    return value


def _sale_text(value, field, position, max_len=100):
    if not isinstance(value, str) or not value.strip() or len(value) > max_len or "<" in value or ">" in value:
        raise _sale_error(position, f"{field} must be plain text of 1-{max_len} chars (no < or >): {value!r}")
    return value.strip()


def _sale_url(value, field, position):
    """https URL without affiliate wrapper or tracking parameters."""
    if not is_https(value) or unwrap_affiliate(value) != value:
        raise _sale_error(position, f"{field} must be an https:// URL without affiliate or utm_* parameters: {value!r}")
    return value


def _sale_limit(value, field, position):
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, int) or not 1 <= value <= LIMIT_PER_PERSON_MAX:
        raise _sale_error(position, f"'{field}' must be an integer 1-{LIMIT_PER_PERSON_MAX} or null: {value!r}")
    return value


def _sale_bool(value, field, position):
    if value is not None and not isinstance(value, bool):
        raise _sale_error(position, f"'{field}' must be true, false or null: {value!r}")
    return value


def _presale(item, index, concert_start, position):
    label = f"presales[{index}]"
    if not isinstance(item, dict):
        raise _sale_error(position, f"{label} must be an object")
    if item.get("kind") not in PRESALE_KINDS:
        raise _sale_error(position, f"{label}.kind must be one of {', '.join(PRESALE_KINDS)}: {item.get('kind')!r}")
    starts_at = _sale_datetime(item.get("starts_at"), f"{label}.starts_at", position)
    ends_at = item.get("ends_at")
    if starts_at >= concert_start:
        raise _sale_error(position, f"{label}.starts_at must be before the concert")
    if ends_at is not None:
        ends_at = _sale_datetime(ends_at, f"{label}.ends_at", position)
        if ends_at <= starts_at:
            raise _sale_error(position, f"{label}.ends_at must be after starts_at")
    reg_url, reg_ends = item.get("registration_url"), item.get("registration_ends_at")
    if (reg_url is None) != (reg_ends is None):
        raise _sale_error(position, f"{label}: registration_url and registration_ends_at go together")
    if reg_url is not None:
        reg_url = _sale_url(reg_url, f"{label}.registration_url", position)
        reg_ends = _sale_datetime(reg_ends, f"{label}.registration_ends_at", position)
        if reg_ends >= starts_at:
            raise _sale_error(position, f"{label}.registration_ends_at must be before starts_at")
    return Presale(
        name=_sale_text(item.get("name"), f"{label}.name", position), kind=item["kind"],
        starts_at=starts_at, ends_at=ends_at, url=_sale_url(item.get("url"), f"{label}.url", position),
        registration_url=reg_url, registration_ends_at=reg_ends,
        code_required=_sale_bool(item.get("code_required"), f"{label}.code_required", position),
        limit_per_person=_sale_limit(item.get("limit_per_person"), f"{label}.limit_per_person", position),
    )


def _channel(item, index, position):
    label = f"channels[{index}]"
    if not isinstance(item, dict):
        raise _sale_error(position, f"channel {index} must be an object")
    if item.get("kind") not in CHANNEL_KINDS:
        raise _sale_error(position, f"channel {index}: kind must be one of {', '.join(CHANNEL_KINDS)}: {item.get('kind')!r}")
    if "url" not in item:
        raise _sale_error(position, f"channel {index}: needs 'url' (null if there is no web page)")
    url = item["url"]
    note = item.get("note")
    try:
        name = _sale_text(item.get("name"), "name", position)
        url = None if url is None else _sale_url(url, "url", position)
        note = None if note is None else _sale_text(note, "note", position)
    except ValueError as error:
        raise _sale_error(position, f"channel {index}: {error}") from None
    return Channel(kind=item["kind"], name=name, url=url, note=note)


def _optional_sale(record, date, time, position):
    """Sale object or None (missing or null). Coherent with the concert date (checked here) and ticket_note (check_ticket_notes)."""
    value = record.get("sale")
    if value is None:
        return None
    if not isinstance(value, dict):
        raise _sale_error(position, f"must be an object or null: {value!r}")
    concert_start = f"{date.isoformat()}T{time or '23:59'}"
    on_sale_at = value.get("on_sale_at")
    if on_sale_at is not None:
        on_sale_at = _sale_datetime(on_sale_at, "on_sale_at", position)
        if on_sale_at >= concert_start:
            raise _sale_error(position, "'on_sale_at' must be before the concert")
    if not is_https(value.get("source")):
        raise _sale_error(position, f"'source' is required and must be an https:// URL: {value.get('source')!r}")
    if not value.get("checked_on"):
        raise _sale_error(position, "'checked_on' is required")
    presales, channels = value.get("presales") or [], value.get("channels") or []
    for key, items in (("presales", presales), ("channels", channels)):
        if not isinstance(items, list) or len(items) > SALE_LIST_MAX:
            raise _sale_error(position, f"'{key}' must be a list of at most {SALE_LIST_MAX} items")
    resale = value.get("resale")
    if resale is not None:
        if not isinstance(resale, dict):
            raise ValueError(f"Concert {position}: 'sale.resale' must be an object {{name, url}}: {resale!r}")
        try:
            resale = Resale(name=_sale_text(resale.get("name"), "name", position), url=_sale_url(resale.get("url"), "url", position))
        except ValueError as error:
            raise ValueError(f"Concert {position}: 'sale.resale': {error}") from None
    return Sale(
        source=value["source"], checked_on=_iso_date(value["checked_on"], "sale.checked_on", position),
        on_sale_at=on_sale_at,
        limit_per_person=_sale_limit(value.get("limit_per_person"), "limit_per_person", position),
        price_may_vary=_sale_bool(value.get("price_may_vary"), "price_may_vary", position),
        presales=tuple(_presale(p, i, concert_start, position) for i, p in enumerate(presales)),
        channels=tuple(_channel(c, i, position) for i, c in enumerate(channels)),
        resale=resale,
    )


def _optional_announced_on(record, position):
    value = record.get("announced_on")
    return None if value is None else _iso_date(value, "announced_on", position)


def check_ticket_notes(concerts, today):
    """Every upcoming concert (date_end or date >= today) needs a ticket_url or a ticket_note.

    `concerts` is an iterable of (label, Concert). Raises ValueError listing the ones missing both.
    """
    concerts = list(concerts)
    missing = [
        f"{label} {c.date.isoformat()} {c.city}" for label, c in concerts
        if (c.date_end or c.date) >= today and c.ticket_url is None and c.ticket_note is None
    ]
    if missing:
        raise ValueError(f"{len(missing)} upcoming concerts without 'ticket_url' or 'ticket_note': " + "; ".join(missing))
    # A sale that has not started and no link: the only honest reason is "not on sale yet" (BOLO-144)
    wrong = [
        f"{label} {c.date.isoformat()} {c.city}" for label, c in concerts
        if c.sale and c.sale.on_sale_at and c.sale.on_sale_at[:10] > today.isoformat()
        and c.ticket_url is None and c.ticket_note != "not_on_sale_yet"
        and c.status not in ("cancelled", "postponed")
    ]
    if wrong:
        raise ValueError(f"{len(wrong)} concerts with a future 'sale.on_sale_at' and no 'ticket_url' need ticket_note 'not_on_sale_yet': " + "; ".join(wrong))


def _optional_area(record, position):
    """Stripped text (1..100 chars, no < or >, no parentheses) or None (missing or null)."""
    value = record.get("area")
    if value is None:
        return None
    if not isinstance(value, str):
        raise ValueError(f"Concert {position}: 'area' must be text or null: {value!r}")
    text = value.strip()
    if not text or len(text) > 100 or re.search(r"[<>()\[\]]", text):
        raise ValueError(f"Concert {position}: 'area' must be 1-100 chars of plain text, without parentheses, brackets or HTML: {value!r}")
    return text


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
        fees=_amount(value.get("fees"), "fees", position, optional=True),
        source=value["source"],
        checked_on=_iso_date(value["checked_on"], "price.checked_on", position),
    )


def _optional_ticket_check(record, position):
    """A TicketCheck or None (missing, null or empty string)."""
    value = record.get("ticket_check")
    if value is None or value == "":
        return None
    if not isinstance(value, dict):
        raise ValueError(f"Concert {position}: 'ticket_check' must be an object or null: {value!r}")
    state = value.get("state")
    if state not in TICKET_CHECK_STATES:
        raise ValueError(
            f"Concert {position}: 'ticket_check.state' must be one of {', '.join(TICKET_CHECK_STATES)}: {state!r}")
    if not is_https(value.get("source")):
        raise ValueError(f"Concert {position}: 'ticket_check.source' must be an https:// URL: {value.get('source')!r}")
    availability = value.get("availability")
    if availability is not None and availability not in TICKET_CHECK_AVAILABILITIES:
        raise ValueError(
            f"Concert {position}: 'ticket_check.availability' must be one of {', '.join(TICKET_CHECK_AVAILABILITIES)} or null: {availability!r}")
    return TicketCheck(
        state=state, source=value["source"], availability=availability,
        checked_on=_iso_date(value.get("checked_on"), "ticket_check.checked_on", position),
    )


def _optional_confirmed_by(record, position):
    """Tuple of https URLs without duplicates (missing, null or empty = ())."""
    value = record.get("confirmed_by")
    if value is None:
        return ()
    if not isinstance(value, list) or not all(is_https(u) for u in value):
        raise ValueError(f"Concert {position}: 'confirmed_by' must be a list of https:// URLs: {value!r}")
    if len(set(value)) != len(value):
        raise ValueError(f"Concert {position}: 'confirmed_by' has duplicates: {value!r}")
    return tuple(value)


def concert_source_hosts(concert):
    """Distinct hosts among source, ticket_url and confirmed_by (two pages of one host count once)."""
    urls = [concert.source, concert.ticket_url, *concert.confirmed_by]
    return {urlparse(u).hostname.lower() for u in urls if u and urlparse(u).hostname}


def _optional_festival(record, position):
    value = record.get("festival")
    if value is None:
        return None
    if not isinstance(value, str) or not SLUG_PATTERN.fullmatch(value):
        raise ValueError(f"Concert {position}: 'festival' must be a kebab-case slug or null: {value!r}")
    return value


def _concert_from_dict(record, position):
    if not isinstance(record, dict):
        raise ValueError(f"Concert {position}: must be a JSON object, not {type(record).__name__}")
    for field in REQUIRED_FIELDS:
        if not record.get(field):
            raise ValueError(f"Concert {position}: missing required field '{field}'")
    for field in ("city", "venue"):
        if not isinstance(record[field], str):
            raise ValueError(f"Concert {position}: '{field}' must be text: {record[field]!r}")

    if re.search(r"[()\[\]]", record["venue"]):
        raise ValueError(
            f"Concert {position}: 'venue' must be the clean venue name, without parentheses or brackets "
            f"(put editorial remarks in 'notes'): {record['venue']!r}"
        )

    time = _optional_time(record, "time", position)
    doors = _optional_time(record, "doors", position)

    ticket_url = record.get("ticket_url") or None
    if ticket_url is not None and not is_https(ticket_url):
        raise ValueError(f"Concert {position}: 'ticket_url' must be https:// or null: {ticket_url!r}")
    if not is_https(record["source"]):
        raise ValueError(f"Concert {position}: 'source' must be an https:// URL: {record['source']!r}")

    date = _iso_date(record["date"], "date", position)
    date_end, date_confirmed = _date_range(record, date, position)
    status = _optional_status(record, position)
    return Concert(
        date=date,
        date_end=date_end,
        date_confirmed=date_confirmed,
        city=record["city"],
        venue=record["venue"],
        ticket_url=ticket_url,
        source=record["source"],
        checked_on=_iso_date(record["checked_on"], "checked_on", position),
        time=time,
        doors=doors,
        status=status,
        price=_optional_price(record, position),
        confirmed_by=_optional_confirmed_by(record, position),
        ticket_check=_optional_ticket_check(record, position),
        notes=_optional_notes(record, position),
        area=_optional_area(record, position),
        ticket_note=_optional_ticket_note(record, ticket_url, position),
        previous_venue=_optional_previous_venue(record, record["venue"], status, position),
        history=_optional_history(record, position),
        festival=_optional_festival(record, position),
        sale=_optional_sale(record, date, time, position),
        announced_on=_optional_announced_on(record, position),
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


# --- Styles catalog and bands ---

def _check_slug(value, label):
    if not isinstance(value, str) or not SLUG_PATTERN.fullmatch(value):
        raise ValueError(f"{label}: 'slug' must be kebab-case (a-z, 0-9, hyphens): {value!r}")


def _read_object(path):
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError(f"{path}: the top-level JSON must be an object, not {type(data).__name__}")
    return data


def load_styles(path=DEFAULT_STYLES_FILE):
    """Reads and validates the styles catalog. Returns {slug: record}."""
    data = _read_object(path)
    records = data.get("styles")
    if not isinstance(records, list):
        raise ValueError(f"{path}: missing the 'styles' list")
    styles = {}
    for position, record in enumerate(records, start=1):
        label = f"Style {position}"
        if not isinstance(record, dict):
            raise ValueError(f"{label}: must be a JSON object")
        _check_slug(record.get("slug"), label)
        slug = record["slug"]
        if slug in styles:
            raise ValueError(f"{label}: duplicated slug {slug!r}")
        name = record.get("name")
        if not isinstance(name, dict) or not all(
            isinstance(name.get(lang), str) and name[lang].strip() for lang in ("es", "en")
        ):
            raise ValueError(f"{label}: 'name' must have non-empty 'es' and 'en' texts")
        styles[slug] = record
    for slug, record in styles.items():
        parent = record.get("parent")
        if parent is None:
            continue
        if parent not in styles:
            raise ValueError(f"Style {slug!r}: 'parent' does not exist: {parent!r}")
        # Walk up the chain: coming back to the start means a cycle (parent == self included)
        seen, current = {slug}, parent
        while current is not None:
            if current in seen:
                raise ValueError(f"Style {slug!r}: 'parent' forms a cycle")
            seen.add(current)
            current = styles[current].get("parent")
    return styles


SOCIAL_HOSTS = {
    "spotify": ("open.spotify.com",),
    "youtube": ("youtube.com", "youtu.be"),
    "instagram": ("instagram.com",),
    "bandcamp": ("bandcamp.com",),
    "x": ("x.com", "twitter.com"),
    "facebook": ("facebook.com",),
}
BIO_MAX_LENGTH = 200
BIO_LANGUAGES = ("es", "en")


def social_host_ok(key, url):
    """True if the https URL points to the service (the host or a subdomain, e.g. www.)."""
    host = (urlparse(url).hostname or "").lower()
    return any(host == h or host.endswith("." + h) for h in SOCIAL_HOSTS[key])


def _check_bio(bio, path):
    if not isinstance(bio, dict) or not bio or any(k not in BIO_LANGUAGES for k in bio):
        raise ValueError(f"{path}: 'bio' must be an object with 'es' and/or 'en': {bio!r}")
    for lang, text in bio.items():
        if not isinstance(text, str) or not text.strip() or len(text) > BIO_MAX_LENGTH or "<" in text or ">" in text:
            raise ValueError(f"{path}: 'bio.{lang}' must be plain text of 1-{BIO_MAX_LENGTH} characters without < or >")


def _check_band_root(path, metadata, styles):
    slug = metadata.get("slug")
    _check_slug(slug, str(path))
    if slug != Path(path).stem:
        raise ValueError(f"{path}: 'slug' ({slug!r}) must match the file name")
    name = metadata.get("name")
    if not isinstance(name, str) or not name.strip():
        raise ValueError(f"{path}: 'name' must be a non-empty text: {name!r}")
    _iso_date(metadata.get("updated_on"), "updated_on", path)

    band_styles = metadata.get("styles")
    if not isinstance(band_styles, dict):
        raise ValueError(f"{path}: 'styles' must be an object with 'primary'")
    primary = band_styles.get("primary")
    secondary = band_styles.get("secondary", [])
    if primary not in styles:
        raise ValueError(f"{path}: 'styles.primary' is not in the catalog: {primary!r}")
    if not isinstance(secondary, list):
        raise ValueError(f"{path}: 'styles.secondary' must be a list: {secondary!r}")
    if len(set(map(str, secondary))) != len(secondary):
        raise ValueError(f"{path}: 'styles.secondary' has duplicates: {secondary!r}")
    for other in secondary:
        if other == primary:
            raise ValueError(f"{path}: 'styles.secondary' repeats the primary style: {other!r}")
        if other not in styles:
            raise ValueError(f"{path}: 'styles.secondary' is not in the catalog: {other!r}")

    if "website" in metadata and not is_https(metadata["website"]):
        raise ValueError(f"{path}: 'website' must be an https:// URL: {metadata['website']!r}")
    if "social" in metadata:
        social = metadata["social"]
        if not isinstance(social, dict) or not all(
            isinstance(k, str) and k and is_https(v) for k, v in social.items()
        ):
            raise ValueError(f"{path}: 'social' must map names to https:// URLs: {social!r}")
        for key, url in social.items():
            if key not in SOCIAL_HOSTS:
                raise ValueError(f"{path}: 'social' key not allowed: {key!r}")
            if not social_host_ok(key, url):
                raise ValueError(f"{path}: 'social.{key}' host does not belong to the service: {url!r}")
    if "bio" in metadata:
        _check_bio(metadata["bio"], path)
    if "description" in metadata:
        description = metadata["description"]
        if not isinstance(description, str) or not description.strip():
            raise ValueError(f"{path}: 'description' must be a non-empty text: {description!r}")


def load_band(path, styles=None):
    """Reads and validates data/bands/<slug>.json. Returns (metadata without 'concerts', list of Concert)."""
    if styles is None:
        styles = load_styles()
    metadata, concerts = load_concerts(path)
    _check_band_root(path, metadata, styles)
    return metadata, concerts


def load_bands(directory=DATA_DIR / "bands", styles=None):
    """Loads every <directory>/*.json band. Returns {slug: (metadata, concerts)}; slugs must be unique."""
    if styles is None:
        styles = load_styles()
    bands = {}
    origin = {}
    for path in sorted(Path(directory).glob("*.json")):
        metadata, concerts = load_band(path, styles)
        slug = metadata["slug"]
        if slug in bands:
            raise ValueError(f"{path}: duplicated slug {slug!r} (already in {origin[slug]})")
        bands[slug] = (metadata, concerts)
        origin[slug] = path
    return bands
