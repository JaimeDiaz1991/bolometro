"""Rumors (BOLO-188): `data/rumors.json`, its format and the rules tying reliability to sources."""
import datetime as dt
import json
import re
from dataclasses import dataclass
from typing import Optional
from urllib.parse import urlparse

from src.concerts import DATA_DIR, SLUG_PATTERN, is_https
from src.ticketing import unwrap_affiliate

DEFAULT_RUMORS_FILE = DATA_DIR / "rumors.json"
KINDS = ("tour", "album", "concert", "collab", "festival")
RELIABILITIES = ("official_hint", "media", "rumor")
STORED_STATUSES = ("rumor", "confirmed", "denied")  # `expired` is computed, never stored
TEXT_MAX = 200
DEFAULT_TTL_DAYS = 60
LANGUAGES = ("es", "en")
_TRACKING = re.compile(r"(utm_.*|affid|aff_id|affiliate|affiliate_id|aff_sub|clickref|awc|irclickid|gclid|fbclid)", re.I)


@dataclass(frozen=True)
class Source:
    url: str
    outlet: str
    published_on: dt.date


@dataclass(frozen=True)
class Rumor:
    id: str
    kind: str
    band: str
    title: dict
    summary: dict
    reliability: str
    status: str
    sources: tuple
    first_seen: dt.date
    checked_on: dt.date
    expires_on: dt.date
    confirmed_concert: Optional[str] = None
    cities: tuple = ()


def effective_status(rumor, today):
    """Stored status, except a still-open rumor past `expires_on`, which is `expired` (computed)."""
    if rumor.status == "rumor" and today > rumor.expires_on:
        return "expired"
    return rumor.status


def _date(record, field, where):
    try:
        return dt.date.fromisoformat(str(record.get(field)))
    except ValueError:
        raise ValueError(f"{where}: '{field}' must be an ISO date: {record.get(field)!r}") from None


def _plain(value, field, where, max_len=TEXT_MAX):
    if not isinstance(value, str) or not value.strip() or len(value.strip()) > max_len or "<" in value or ">" in value:
        raise ValueError(f"{where}: '{field}' must be plain text of 1-{max_len} chars (no < or >)")
    return value.strip()


def _i18n(record, field, where):
    value = record.get(field)
    if not isinstance(value, dict) or set(value) != set(LANGUAGES):
        raise ValueError(f"{where}: '{field}' needs exactly the languages {LANGUAGES}")
    return {k: _plain(value[k], f"{field}.{k}", where) for k in LANGUAGES}


def _host(url):
    return (urlparse(url).hostname or "").lower()


def _is_official(url, hosts):
    host = _host(url)
    return any(host == h or host.endswith("." + h) for h in hosts)


def _source(item, where, index):
    where = f"{where} source {index + 1}"
    if not isinstance(item, dict):
        raise ValueError(f"{where}: must be an object")
    url = item.get("url")
    if not is_https(url):
        raise ValueError(f"{where}: 'url' must be https://: {url!r}")
    query = urlparse(url).query
    tracked = any(_TRACKING.fullmatch(p.split("=", 1)[0]) for p in query.split("&") if p)
    if tracked or unwrap_affiliate(url) != url:
        raise ValueError(f"{where}: 'url' must not carry affiliate or tracking parameters: {url!r}")
    outlet = _plain(item.get("outlet"), "outlet", where, 100)
    return Source(url=url, outlet=outlet, published_on=_date(item, "published_on", where))


def _rumor(record, position, official_hosts):
    where = f"Rumor {position}"
    if not isinstance(record, dict):
        raise ValueError(f"{where}: must be a JSON object")
    rid = record.get("id")
    if not isinstance(rid, str) or not SLUG_PATTERN.fullmatch(rid):
        raise ValueError(f"{where}: 'id' must be kebab-case: {rid!r}")
    where = f"Rumor {rid}"
    kind = record.get("kind")
    if kind not in KINDS:
        raise ValueError(f"{where}: 'kind' must be one of {KINDS}")
    reliability = record.get("reliability")
    if reliability not in RELIABILITIES:
        raise ValueError(f"{where}: 'reliability' must be one of {RELIABILITIES}")
    status = record.get("status")
    if status == "expired":
        raise ValueError(f"{where}: 'expired' is computed from 'expires_on', do not store it")
    if status not in STORED_STATUSES:
        raise ValueError(f"{where}: 'status' must be one of {STORED_STATUSES}")
    raw_sources = record.get("sources")
    if not isinstance(raw_sources, list) or not raw_sources:
        raise ValueError(f"{where}: 'sources' must be a non-empty list")
    sources = tuple(_source(s, where, i) for i, s in enumerate(raw_sources))
    band = _plain(record.get("band"), "band", where, 100)
    hosts = official_hosts.get(band, ()) if isinstance(official_hosts, dict) else (official_hosts or ())
    official = [s for s in sources if _is_official(s.url, hosts)]
    other = [s for s in sources if s not in official]
    if reliability == "official_hint" and not official:
        raise ValueError(f"{where}: 'official_hint' needs a source from an official domain of the band, promoter, venue or festival")
    if reliability == "media" and not other:
        raise ValueError(f"{where}: 'media' needs at least one media source")
    if reliability != "rumor" and not official and len(other) < 2:
        raise ValueError(f"{where}: a single non-official source can only be 'rumor'")
    first_seen = _date(record, "first_seen", where)
    expires = _date(record, "expires_on", where) if record.get("expires_on") is not None \
        else first_seen + dt.timedelta(days=DEFAULT_TTL_DAYS)
    if expires < first_seen:
        raise ValueError(f"{where}: 'expires_on' is before 'first_seen'")
    confirmed = record.get("confirmed_concert")
    if status == "confirmed":
        if not isinstance(confirmed, str) or not SLUG_PATTERN.fullmatch(confirmed):
            raise ValueError(f"{where}: 'confirmed' needs 'confirmed_concert' (concert slug)")
    elif confirmed is not None:
        raise ValueError(f"{where}: 'confirmed_concert' only applies to status 'confirmed'")
    cities = record.get("cities", [])
    if not isinstance(cities, list):
        raise ValueError(f"{where}: 'cities' must be a list")
    return Rumor(
        id=rid, kind=kind, band=band, title=_i18n(record, "title", where), summary=_i18n(record, "summary", where),
        reliability=reliability, status=status, sources=sources, first_seen=first_seen,
        checked_on=_date(record, "checked_on", where), expires_on=expires, confirmed_concert=confirmed,
        cities=tuple(_plain(c, "cities", where, 100) for c in cities),
    )


def validate_rumors(data, official_hosts=None):
    """Validates `{"rumors": [...]}`. `official_hosts`: set of hosts, or {band: hosts}."""
    records = data.get("rumors") if isinstance(data, dict) else None
    if not isinstance(records, list):
        raise ValueError("rumors: missing the 'rumors' list")
    rumors = [_rumor(r, i + 1, official_hosts) for i, r in enumerate(records)]
    seen = set()
    for r in rumors:
        if r.id in seen:
            raise ValueError(f"duplicate rumor id: {r.id}")
        seen.add(r.id)
    return rumors


def official_hosts_of(bands, festivals=()):
    """{band slug or name: hosts}. `bands` is the result of `load_bands` ({slug: (metadata, concerts)})."""
    out = {}
    for slug, (meta, _concerts) in bands.items():
        hosts = set()
        for url in [meta.get("website"), *(meta.get("social") or {}).values()]:
            if isinstance(url, str) and _host(url):
                hosts.add(_host(url))
        for key in (slug, meta.get("name")):
            if key:
                out.setdefault(key, set()).update(hosts)
    for f in festivals:
        out.setdefault(f.slug, set()).add(_host(f.website))
        out[f.name] = out[f.slug]
    return out


def load_rumors(path=DEFAULT_RUMORS_FILE, official_hosts=None):
    return validate_rumors(json.loads(path.read_text(encoding="utf-8")), official_hosts)
