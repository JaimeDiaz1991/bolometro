"""Ticketing verification: extract data from a ticket page, cross-check it with the concert and update it.

Standard library only, no network (fetching lives in ticket_monitor.py). The extractors read the
schema.org/Event JSON-LD that ticketing sites publish plus a few visible texts. A missing field is
always None: nothing is invented.
"""
import copy
import datetime as dt
import json
import re
import unicodedata
from zoneinfo import ZoneInfo
from dataclasses import dataclass, replace
from html.parser import HTMLParser
from typing import Optional
from urllib.parse import parse_qs, unquote, urlparse, urlsplit, urlunsplit

# Same value as PRICE_STALE_AFTER_DAYS in web/src/staleness.js
PRICE_STALE_AFTER_DAYS = 14
HISTORY_MAX = 10  # same as src/concerts.py

# Availability vocabulary of the extractor (not the same as the `status` of the data)
AVAILABILITIES = ("on_sale", "limited", "sold_out", "cancelled", "postponed", "not_on_sale_yet")
# Availabilities persisted in ticket_check.availability (BOLO-145)
CHECK_AVAILABILITIES = ("on_sale", "limited", "not_on_sale_yet", "sold_out")
# Days «limited» stays valid; same value as LIMITED_STALE_AFTER_DAYS in web/src/shared/sale-state.ts (web/src/staleness.js)
LIMITED_STALE_AFTER_DAYS = 3
MADRID = ZoneInfo("Europe/Madrid")
# Availabilities that are persisted as `status`
PERSISTED_STATUSES = ("sold_out", "cancelled", "postponed")

# host (without "www.") -> provider
PROVIDER_HOSTS = {
    "woutick.com": "woutick",
    "hfmncrew.com": "hfmn_crew",
    "universe.com": "universe",
    "ticketvip.es": "ticketvip",
    "dice.fm": "dice",
    "taquilla.com": "taquilla",
    # Manual (BOLO-103): the site blocks automated reads; only pages saved by hand (--offline)
    "entradas.com": "entradas_com",
}


# Affiliate wrappers: (host suffix, query parameter holding the real URL)
AFFILIATE_WRAPPERS = (
    ("awin1.com", "ued"),
    ("evyy.net", "u"),
    ("impact.com", "u"),
    ("tradedoubler.com", "url"),
)
_TRACKING_PARAM = re.compile(r"(utm_.*|affid|aff_id|affiliate|affiliate_id|aff_sub|clickref|awc|irclickid|gclid|fbclid)", re.I)
_MAX_UNWRAP_DEPTH = 5


def _strip_tracking(url):
    """Removes tracking parameters keeping the rest of the query byte for byte."""
    parts = urlsplit(url)
    if not parts.query:
        return url
    kept = [p for p in parts.query.split("&") if not _TRACKING_PARAM.fullmatch(unquote(p.split("=", 1)[0]))]
    return urlunsplit(parts._replace(query="&".join(kept)))


def _wrapped_target(url):
    """Real URL inside an affiliate link (percent-decoded), or None if it is not one we recognize."""
    parts = urlsplit(url)
    host = (parts.hostname or "").lower()
    for suffix, param in AFFILIATE_WRAPPERS:
        if host == suffix or host.endswith("." + suffix):
            values = parse_qs(parts.query).get(param)
            if not values:
                return None
            target = values[0]
            # parse_qs decoded once; decode again while it still looks encoded
            while re.match(r"https?%3a", target, re.I):
                target = unquote(target)
            return target
    return None


def unwrap_affiliate(url):
    """Real ticketing URL behind an affiliate link, without tracking parameters (pure, no network).

    Conservative: anything not recognized, not https or without a usable target is returned unchanged.
    Idempotent.
    """
    if not isinstance(url, str) or not url.strip() or not url.startswith("https://"):
        return url
    current = url
    for _ in range(_MAX_UNWRAP_DEPTH):
        target = _wrapped_target(current)
        if target is None:
            break
        if not target[:8].lower() == "https://":
            return url
        current = "https://" + target[8:]  # HTTPS%3A... in capitals is the same scheme
    else:
        return url
    return _strip_tracking(current)


@dataclass(frozen=True)
class TicketInfo:
    date: Optional[str] = None  # YYYY-MM-DD
    time: Optional[str] = None  # HH:MM
    doors: Optional[str] = None  # HH:MM
    venue: Optional[str] = None
    city: Optional[str] = None
    price_min: Optional[float] = None
    price_max: Optional[float] = None
    fees_included: Optional[bool] = None  # None = the page does not say
    fees: Optional[float] = None  # booking fees in EUR, when the page gives the amount
    currency: Optional[str] = None
    availability: Optional[str] = None  # one of AVAILABILITIES
    on_sale_at: Optional[str] = None  # YYYY-MM-DDTHH:MM Madrid time, from offers.validFrom / availabilityStarts
    warnings: tuple = ()


@dataclass(frozen=True)
class Verdict:
    state: str  # "ok", "mismatch" or "unverifiable"
    alerts: tuple = ()  # dicts {field, expected, found}


def detect_provider(url):
    """Provider name from the URL host (subdomains included), or None."""
    try:
        host = (urlparse(url).hostname or "").lower()
    except (ValueError, AttributeError):
        return None
    for known, provider in PROVIDER_HOSTS.items():
        if host == known or host.endswith("." + known):
            return provider
    return None


# --- HTML reading ---

class _PageReader(HTMLParser):
    """Collects the JSON-LD blocks and the visible text."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.blocks = []
        self.text = []
        self._ld = None
        self._skip = 0

    def handle_starttag(self, tag, attrs):
        if tag == "script" and dict(attrs).get("type") == "application/ld+json":
            self._ld = []
        elif tag in ("script", "style"):
            self._skip += 1

    def handle_endtag(self, tag):
        if tag == "script" and self._ld is not None:
            self.blocks.append("".join(self._ld))
            self._ld = None
        elif tag in ("script", "style") and self._skip:
            self._skip -= 1

    def handle_data(self, data):
        if self._ld is not None:
            self._ld.append(data)
        elif not self._skip:
            self.text.append(data)


def _events(blocks):
    """Event objects found in the JSON-LD blocks (invalid JSON is ignored)."""
    found = []

    def visit(node):
        if isinstance(node, list):
            for item in node:
                visit(item)
        elif isinstance(node, dict):
            kind = node.get("@type")
            kinds = kind if isinstance(kind, list) else [kind]
            if any(isinstance(k, str) and k.endswith("Event") for k in kinds):
                found.append(node)
            visit(node.get("@graph"))

    for block in blocks:
        try:
            visit(json.loads(block))
        except ValueError:
            continue
    return found


def _number(value):
    try:
        number = float(str(value).replace(",", "."))
    except ValueError:
        return None
    return number if number >= 0 and number == number and number != float("inf") else None


def _time(value):
    return value if isinstance(value, str) and re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", value) else None


def _split_start(value):
    """'2027-03-13T21:00:00+01:00' -> ('2027-03-13', '21:00'); the time is the local one written in the page."""
    match = re.match(r"(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?", value) if isinstance(value, str) else None
    if not match:
        return None, None
    try:
        dt.date.fromisoformat(match.group(1))
    except ValueError:
        return None, None
    return match.group(1), _time(match.group(2))


def _availability(event, offers):
    """Maps eventStatus and offers.availability to AVAILABILITIES (event status first)."""
    status = str(event.get("eventStatus") or "")
    if status.endswith("EventCancelled"):
        return "cancelled"
    if status.endswith("EventPostponed"):
        return "postponed"
    values = [str(o.get("availability") or "").rsplit("/", 1)[-1] for o in offers]
    if any(v in ("InStock", "OnlineOnly", "InStoreOnly") for v in values):
        return "on_sale"
    if "LimitedAvailability" in values:
        return "limited"
    if any(v in ("PreOrder", "PreSale") for v in values):
        return "not_on_sale_yet"
    if any(v in ("SoldOut", "OutOfStock", "Discontinued") for v in values):
        return "sold_out"
    return None


def _madrid_datetime(value):
    """'2027-01-10T09:00:00Z' -> '2027-01-10T10:00' (Madrid). No time or no valid date: None. Without zone it is already local."""
    if not isinstance(value, str) or not re.match(r"\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}", value):
        return None
    try:
        moment = dt.datetime.fromisoformat(re.sub(r"Z$", "+00:00", value.strip()))
    except ValueError:
        return None
    if moment.tzinfo is not None:
        moment = moment.astimezone(MADRID)
    return moment.strftime("%Y-%m-%dT%H:%M")


def _on_sale_at(offers):
    found = sorted(filter(None, (_madrid_datetime(o.get(k)) for o in offers for k in ("validFrom", "availabilityStarts"))))
    return found[0] if found else None


def effective_availability(check, today):
    """Availability of a ticket_check dict as the front reads it: «limited» older than 3 days is on_sale."""
    availability = (check or {}).get("availability")
    if availability == "limited":
        checked = _iso((check or {}).get("checked_on"))
        if checked is None or (today - checked).days > LIMITED_STALE_AFTER_DAYS:
            return "on_sale"
    return availability


def _text_value(node, key):
    value = node.get(key) if isinstance(node, dict) else None
    return value.strip() or None if isinstance(value, str) else None


# Visible texts about fees. "Not included" is checked first.
_FEES_NOT_INCLUDED = re.compile(r"\+\s*gastos|m(?:a|\u00e1)s gastos|gastos no incluid|no incluye gastos|not included|excl\w* fees", re.I)
_FEES_INCLUDED = re.compile(r"gastos(?: de gesti(?:o|\u00f3)n)? incluid|incluye gastos|fees included|incl\w* fees", re.I)


def _fees(text):
    if _FEES_NOT_INCLUDED.search(text):
        return False
    if _FEES_INCLUDED.search(text):
        return True
    return None


# HFMN Crew paints the ticket selector on the client: "Entrada general 30 € + 3 € gastos"
_SELECTOR_LINE = re.compile(r"(\d+(?:[.,]\d+)?)\s*€\s*\+\s*(\d+(?:[.,]\d+)?)\s*€\s*gastos", re.I)
_NOT_A_TICKET = re.compile(r"pack|\bcd\b|vinilo", re.I)
_SOLD_OUT_TEXT = re.compile(r"\bagotad[oa]s?\b|\bsold out\b", re.I)


def _selector_text(text):
    """(price_min, price_max, fees, availability) read from the visible text of an HFMN selector.

    Lines of packs (pack, cd, vinilo) are not tickets and are ignored. Everything is None if nothing matches.
    """
    prices, fees, previous_end = [], [], 0
    for match in _SELECTOR_LINE.finditer(text):
        label = text[previous_end:match.start()][-40:]
        previous_end = match.end()
        if _NOT_A_TICKET.search(label):
            continue
        prices.append(_number(match.group(1)))
        fees.append(_number(match.group(2)))
    if not prices:
        return None, None, None, None
    availability = "sold_out" if _SOLD_OUT_TEXT.search(text) else None
    return min(prices), max(prices), min(fees), availability


# Conservative: a time only counts next to its label ("Puertas 19:30", "Inicio 21:00")
_DOORS_TEXT = re.compile(r"\b(?:puertas|doors)\s*(?:abren\s*)?(?:a las\s*|:\s*)?([01]?\d|2[0-3])[:h]([0-5]\d)\b", re.I)
_START_TEXT = re.compile(r"\b(?:inicio|comienzo|show|start)\s*(?:a las\s*|:\s*)?([01]?\d|2[0-3])[:h]([0-5]\d)\b", re.I)


def _times_from_text(text):
    """(time, doors) read from labelled visible text; None for what is not clearly written."""
    def find(pattern):
        match = pattern.search(text)
        return _time(f"{int(match.group(1)):02d}:{match.group(2)}") if match else None

    return find(_START_TEXT), find(_DOORS_TEXT)


def _with_text_times(info, text):
    """Fills time/doors from the visible text only where the JSON-LD gave none. 00:00 is not a real time."""
    time, doors = _times_from_text(text)
    time = info.time if info.time and info.time != "00:00" else (time if time != "00:00" else None)
    warnings = info.warnings
    doors = info.doors or (doors if doors != "00:00" else None)
    # A small-hours start (< 06:00) with evening doors is valid
    if doors and time and doors > time and time >= "06:00":
        warnings += (f"doors {doors} later than start {time}: doors discarded",)
        doors = None
    return replace(info, time=time, doors=doors, warnings=warnings)


def extract(html, url=None):
    """TicketInfo from the HTML of a ticket page. Never raises: a page without data gives an empty TicketInfo."""
    reader = _PageReader()
    try:
        reader.feed(html if isinstance(html, str) else "")
        reader.close()
    except Exception:  # broken markup: use what was read so far
        pass
    text = " ".join(" ".join(reader.text).split())
    info = _from_json_ld(reader)
    if info != TicketInfo():
        info = _with_text_times(info, text)
    if detect_provider(url) == "entradas_com" and info == TicketInfo():
        # Blocked or unreadable page: explicit warning, never a false "verified"
        return replace(info, warnings=("entradas.com page without event data (blocked or changed?)",))
    if detect_provider(url) != "hfmn_crew" or info.price_min is not None:
        return info
    # HFMN without a price in JSON-LD: try the visible text of the selector
    low, high, fees, availability = _selector_text(text)
    if low is None:
        return replace(info, warnings=info.warnings + ("price not found in static HTML (client-rendered?)",))
    return replace(
        info, price_min=low, price_max=high, fees=fees, fees_included=False, currency="EUR",
        availability=info.availability or availability,
    )


def _from_json_ld(reader):
    events = _events(reader.blocks)
    if not events:
        return TicketInfo()
    event = events[0]

    date, time = _split_start(event.get("startDate"))
    raw_offers = event.get("offers")
    offers = [o for o in (raw_offers if isinstance(raw_offers, list) else [raw_offers]) if isinstance(o, dict)]
    location = event.get("location") if isinstance(event.get("location"), dict) else {}
    address = location.get("address")

    amounts, currencies = [], set()
    for offer in offers:
        for key in ("price", "lowPrice", "highPrice"):
            amount = _number(offer.get(key))
            if amount is not None:
                amounts.append(amount)
        if offer.get("priceCurrency"):
            currencies.add(str(offer["priceCurrency"]).upper())
    currency = sorted(currencies)[0] if len(currencies) == 1 else ("EUR" if "EUR" in currencies else None)

    warnings = []
    price_min = price_max = None
    if amounts and currencies == {"EUR"}:
        price_min, price_max = min(amounts), max(amounts)
    elif amounts:
        warnings.append(f"price ignored: currency {', '.join(sorted(currencies)) or 'unknown'} is not EUR")

    return TicketInfo(
        date=date,
        time=time,
        doors=_time(event.get("doorTime")),
        venue=_text_value(location, "name"),
        city=_text_value(address, "addressLocality") if isinstance(address, dict)
        else (address.strip() or None if isinstance(address, str) else None),
        price_min=price_min,
        price_max=price_max,
        fees_included=_fees(" ".join(reader.text)),
        currency=currency,
        availability=_availability(event, offers),
        on_sale_at=_on_sale_at(offers),
        warnings=tuple(warnings),
    )


# --- Cross-check ---

def _norm(value):
    """Lowercase, no accents, single spaces."""
    text = unicodedata.normalize("NFD", str(value or "")).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", text.lower()).strip()


def _same_place(expected, found):
    a, b = _norm(expected), _norm(found)
    return bool(a and b) and (a == b or a in b or b in a)


def cross_check(concert, info):
    """Compares date, city and venue of the page with the concert dict.

    "mismatch" if any present field differs; "unverifiable" if the page has no date (and nothing differs);
    "ok" otherwise. Missing page data is never a mismatch.
    """
    alerts = []
    if info.date is not None and info.date != concert.get("date"):
        alerts.append({"field": "date", "expected": concert.get("date"), "found": info.date})
    for field in ("city", "venue"):
        found = getattr(info, field)
        if found is not None and not _same_place(concert.get(field), found):
            alerts.append({"field": field, "expected": concert.get(field), "found": found})
    if alerts:
        return Verdict("mismatch", tuple(alerts))
    if info.date is None:
        return Verdict("unverifiable")
    return Verdict("ok")


# --- Applying the verification ---

def _iso(value):
    try:
        return dt.date.fromisoformat(value) if isinstance(value, str) else None
    except ValueError:
        return None


def is_price_fresh(price, today):
    """A price with https source and a checked_on not older than PRICE_STALE_AFTER_DAYS."""
    if not isinstance(price, dict) or not str(price.get("source") or "").startswith("https://"):
        return False
    checked = _iso(price.get("checked_on"))
    return checked is not None and (today - checked).days <= PRICE_STALE_AFTER_DAYS


def apply_verification(concert, info, url_ok, today):
    """Returns a copy of the concert dict updated with the result of the verification (pure)."""
    out = copy.deepcopy(concert)
    url = out.get("ticket_url")
    # Invariant: never a price without source and checked_on
    old = out.get("price")
    if old is not None and not (isinstance(old, dict) and old.get("source") and old.get("checked_on")):
        out.pop("price")
    if not url:
        return out

    def check(state, availability=None):
        out["ticket_check"] = {"state": state, "availability": availability if availability in CHECK_AVAILABILITIES else None,
                               "checked_on": today.isoformat(), "source": url}

    if not url_ok:
        check("broken")
        return out
    verdict = cross_check(out, info)
    if verdict.state == "mismatch":
        check("mismatch")
        return out
    if verdict.state == "unverifiable":
        return out

    check("ok", info.availability)
    # Fill the start time only when missing: an existing one is never overwritten
    if info.time and not out.get("time"):
        out["time"] = info.time
    # Same rule for the doors time (BOLO-84): fill only if missing
    if info.doors and not out.get("doors"):
        out["doors"] = info.doors
    if info.price_min is not None:
        high = info.price_max if info.price_max is not None else info.price_min
        out["price"] = {
            "min": info.price_min, "max": high, "currency": "EUR", "fees_included": info.fees_included,
            "door_min": (out.get("price") or {}).get("door_min"), "fees": info.fees, "source": url, "checked_on": today.isoformat(),
        }
    elif "price" in out and not is_price_fresh(out["price"], today):
        out.pop("price")
    if info.availability in PERSISTED_STATUSES:
        out["status"] = info.availability
    elif info.availability in ("on_sale", "limited") and out.get("status") == "sold_out":
        # Back on sale: the status goes away and the change is recorded (most recent first, max 10)
        out.pop("status")
        entry = {"on": today.isoformat(), "change": "status", "from": "sold_out", "to": "on_sale"}
        history = [h for h in out.get("history") or [] if h != entry]
        out["history"] = ([entry] + history)[:HISTORY_MAX]
    elif info.availability == "on_sale" and out.get("status") in PERSISTED_STATUSES:
        out.pop("status")
    proposed = proposed_on_sale_at(out, info, today)
    if proposed:
        sale = out.get("sale")
        if sale is None:
            out["sale"] = {"source": url, "checked_on": today.isoformat(), "on_sale_at": proposed}
        elif not sale.get("on_sale_at"):
            out["sale"] = {**sale, "on_sale_at": proposed}
    return out


def proposed_on_sale_at(concert, info, today):
    """The sale start found in the page if it is usable: future (by date) and before the concert; else None."""
    found = info.on_sale_at
    if not found or found[:10] < today.isoformat():
        return None
    if found >= f"{concert.get('date')}T{concert.get('time') or '23:59'}":
        return None
    return found


def back_on_sale(before, after):
    """True if the concert was sold out and the verification took the status away."""
    return before.get("status") == "sold_out" and after.get("status") != "sold_out"
