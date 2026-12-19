"""Ticketmaster Discovery API reader for the announcements radar (BOLO-183)."""
import datetime as dt
import os
from dataclasses import dataclass, field
from typing import Optional
from urllib.parse import urlencode
from zoneinfo import ZoneInfo

from src.source_reader import sanitize

BASE_URL = "https://app.ticketmaster.com/discovery/v2/events.json"
MADRID = ZoneInfo("Europe/Madrid")
KEY_ENV = "TICKETMASTER_API_KEY"


@dataclass(frozen=True)
class TmEvent:
    artist: str
    venue: str
    city: str
    date: str  # YYYY-MM-DD, Madrid
    time: Optional[str]  # HH:MM, Madrid
    url: str
    on_sale_at: Optional[str] = None  # YYYY-MM-DDTHH:MM, Madrid
    presales: tuple = field(default=())  # dicts {name, starts_at, ends_at, url}


def build_url(key, today, sort="onSaleStartDate,asc", size=100):
    params = {
        "apikey": key, "countryCode": "ES", "classificationName": "music",
        "sort": sort, "size": size, "startDateTime": f"{today.isoformat()}T00:00:00Z",
    }
    return f"{BASE_URL}?{urlencode(params)}"


def _madrid(value):
    """UTC ISO string -> datetime in Madrid, or None."""
    if not isinstance(value, str):
        return None
    try:
        moment = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    return moment.astimezone(MADRID) if moment.tzinfo else None


def _stamp(value):
    moment = _madrid(value)
    return moment.strftime("%Y-%m-%dT%H:%M") if moment else None


def parse(data):
    """Events of a Discovery response (dict). Entries without a usable date are skipped."""
    events = []
    raw = ((data or {}).get("_embedded") or {}).get("events") or []
    for item in raw:
        if not isinstance(item, dict):
            continue
        start = ((item.get("dates") or {}).get("start")) or {}
        moment = _madrid(start.get("dateTime"))
        date = moment.strftime("%Y-%m-%d") if moment else start.get("localDate")
        if not date:
            continue
        embedded = item.get("_embedded") or {}
        venue = (embedded.get("venues") or [{}])[0]
        attractions = embedded.get("attractions") or []
        artist = sanitize((attractions[0] if attractions else {}).get("name") or item.get("name"), 100)
        sales = item.get("sales") or {}
        presales = []
        for p in sales.get("presales") or []:
            starts = _stamp(p.get("startDateTime"))
            if starts and p.get("name"):
                presales.append({
                    "name": sanitize(p["name"], 100), "starts_at": starts,
                    "ends_at": _stamp(p.get("endDateTime")), "url": p.get("url") or item.get("url"),
                })
        events.append(TmEvent(
            artist=artist, venue=sanitize(venue.get("name"), 100), city=sanitize((venue.get("city") or {}).get("name"), 100),
            date=date, time=moment.strftime("%H:%M") if moment else None, url=item.get("url") or "",
            on_sale_at=_stamp((sales.get("public") or {}).get("startDateTime")), presales=tuple(presales),
        ))
    return events


def api_key(environ=None):
    return (environ if environ is not None else os.environ).get(KEY_ENV) or None
