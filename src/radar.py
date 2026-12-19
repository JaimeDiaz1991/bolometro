"""Announcements and sales radar (BOLO-183).

Finds concerts and sale dates of bands not in data/ yet (Ticketmaster + official pages),
cross-checks two sources of different hosts and proposes the change. It never writes to data/
unless --write is passed; the workflow opens a PR on a bot branch (docs/radar-workflow.yml.md).
"""
import argparse
import datetime as dt
import json
import re
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional
from urllib.parse import urlparse

from src import radar_ticketmaster as tm
from src import source_reader
from src.concerts import DATA_DIR, SLUG_PATTERN, _concert_from_dict, _optional_sale
from src.source_reader import sanitize
from src.ticketing import _madrid_datetime, detect_provider, unwrap_affiliate

# Venue or official hosts that count as the "official" second source; more in data/radar-sources.json
OFFICIAL_HOSTS = {"movistararena.es", "wizinkcenter.es"}
SOURCES_FILE = DATA_DIR / "radar-sources.json"
HIGH_PRIORITY_DAYS = 14
MADRID_TM_HOSTS = ("ticketmaster.es", "ticketmaster.com")


@dataclass
class Announcement:
    artist: str
    date: str  # YYYY-MM-DD
    venue: str = ""
    city: str = ""
    time: Optional[str] = None
    on_sale_at: Optional[str] = None  # YYYY-MM-DDTHH:MM Madrid
    presales: list = field(default_factory=list)
    channels: list = field(default_factory=list)
    sources: list = field(default_factory=list)  # https URLs
    ticketmaster: bool = False


def norm(value):
    text = unicodedata.normalize("NFKD", str(value or "")).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", " ", text).strip()


def slugify(value):
    return norm(value).replace(" ", "-")


def host(url):
    return (urlparse(url or "").hostname or "").lower()


def _in_hosts(hostname, hosts):
    return any(hostname == h or hostname.endswith("." + h) for h in hosts)


def load_sources(path=SOURCES_FILE):
    """Optional config: {"official_hosts": [...], "pages": [urls]}."""
    try:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {"official_hosts": [], "pages": []}
    return {"official_hosts": list(data.get("official_hosts") or []), "pages": list(data.get("pages") or [])}


# --- Readers -> Announcement ---

def from_ticketmaster(events):
    return [
        Announcement(e.artist, e.date, e.venue, e.city, e.time, e.on_sale_at, list(e.presales), [], [e.url], True)
        for e in events
    ]


def _channel(url, venue_page):
    """Official sale channel from an offer URL; the page itself is the venue web."""
    clean = unwrap_affiliate(url)
    if detect_provider(clean) or not venue_page:
        name, kind = host(clean).removeprefix("www."), "ticketer"
    else:
        name, kind = host(clean).removeprefix("www."), "venue_web"
    return {"kind": kind, "name": sanitize(name, 100), "url": clean, "note": None}


def from_page(html, url):
    """Announcements of an official page. Only structured JSON-LD fields are used, never the visible text."""
    announcements = []
    for event in source_reader.read_page(html).events:
        date = str(event.get("startDate") or "")[:10]
        name = sanitize(((event.get("performer") or {}) if isinstance(event.get("performer"), dict) else {}).get("name")
                        or event.get("name"), 100)
        if not name or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", date):
            continue
        location = event.get("location") if isinstance(event.get("location"), dict) else {}
        address = location.get("address") if isinstance(location.get("address"), dict) else {}
        raw = event.get("offers")
        offers = [o for o in (raw if isinstance(raw, list) else [raw]) if isinstance(o, dict)]
        on_sale = sorted(filter(None, (_madrid_datetime(o.get("validFrom")) for o in offers)))
        time = re.search(r"T(\d{2}:\d{2})", str(event.get("startDate")))
        channels = [{"kind": "venue_web", "name": sanitize(location.get("name") or host(url), 100), "url": url, "note": None}]
        channels += [_channel(o["url"], True) for o in offers if isinstance(o.get("url"), str) and o["url"].startswith("https://")]
        announcements.append(Announcement(
            name, date, sanitize(location.get("name"), 100), sanitize(address.get("addressLocality"), 100),
            time.group(1) if time else None, on_sale[0] if on_sale else None, [], channels, [url],
        ))
    return announcements


# --- Fusion and rules ---

def merge(announcements):
    """One announcement per (normalized artist, date); official values win over Ticketmaster's."""
    merged = {}
    for a in sorted(announcements, key=lambda a: a.ticketmaster):  # official first
        key = (norm(a.artist), a.date)
        if key not in merged:
            merged[key] = Announcement(a.artist, a.date)
        m = merged[key]
        for attr in ("venue", "city", "time", "on_sale_at"):
            if not getattr(m, attr) and getattr(a, attr):
                setattr(m, attr, getattr(a, attr))
        m.presales += [p for p in a.presales if p["starts_at"] not in {x["starts_at"] for x in m.presales}]
        m.channels += [c for c in a.channels if c["url"] not in {x["url"] for x in m.channels}]
        m.sources += [s for s in a.sources if s not in m.sources]
        m.ticketmaster = m.ticketmaster or a.ticketmaster
    return list(merged.values())


def load_data(data_dir):
    """Bands in data/: {slug: {name, dates: {date: concert dict}}}."""
    bands = {}
    for path in sorted(Path(data_dir).glob("*.json")):
        try:
            record = json.loads(path.read_text(encoding="utf-8"))
        except ValueError:
            continue
        if isinstance(record, dict) and record.get("slug"):
            bands[record["slug"]] = {"name": record.get("name", ""), "dates": {c.get("date"): c for c in record.get("concerts", [])}}
    return bands


def _find_band(a, bands):
    slug = slugify(a.artist)
    if slug in bands:
        return slug
    return next((s for s, b in bands.items() if norm(b["name"]) == norm(a.artist)), None)


def _sale_record(a, today):
    sale = {"source": next((s for s in a.sources if not _is_tm(s)), a.sources[0]), "checked_on": today.isoformat()}
    if a.on_sale_at:
        sale["on_sale_at"] = a.on_sale_at
    if a.presales:
        sale["presales"] = [
            {"name": p["name"], "kind": "other", "starts_at": p["starts_at"], "ends_at": p["ends_at"], "url": p["url"]}
            for p in a.presales
        ]
    if a.channels:
        sale["channels"] = a.channels
    return sale


def _merged_sale(existing, missing, sources, today):
    """The sale as --write leaves it: what data/ already has always wins."""
    sale = dict(existing or {"source": sources[0], "checked_on": today})
    sale.update({k: v for k, v in missing.items() if not sale.get(k)})
    return sale


def _is_tm(url):
    return _in_hosts(host(url), MADRID_TM_HOSTS)


def _priority(on_sale_at, today):
    if on_sale_at:
        days = (dt.date.fromisoformat(on_sale_at[:10]) - today).days
        if 0 <= days <= HIGH_PRIORITY_DAYS:
            return "high"
    return "normal"


def evaluate(announcements, bands, today, official_hosts=()):
    """Returns (proposals, rejected). Reasons: non_https, past_date, single_source, duplicate, no_sale_info, invalid."""
    official = set(OFFICIAL_HOSTS) | set(official_hosts)
    proposals, rejected = [], []
    clean = []
    for a in announcements:
        bad = [s for s in a.sources if not s.startswith("https://")]
        if bad:
            rejected.append({"artist": a.artist, "date": a.date, "reason": "non_https", "detail": bad[0]})
        else:
            # Only https links reach the proposals (presales and channels too)
            a.presales = [x for x in a.presales if str(x.get("url") or "").startswith("https://")]
            a.channels = [x for x in a.channels if str(x.get("url") or "").startswith("https://")]
            clean.append(a)
    for a in merge(clean):
        def reject(reason, detail=""):
            rejected.append({"artist": a.artist, "date": a.date, "reason": reason, "detail": detail})

        if a.date < today.isoformat():
            reject("past_date")
            continue
        if a.on_sale_at and a.on_sale_at[:10] < today.isoformat():
            a.on_sale_at = None  # the sale already started: not radar news, the concert still is
        slug = _find_band(a, bands)
        existing = bands[slug]["dates"].get(a.date) if slug else None
        has_official = any(_in_hosts(host(s), official) for s in a.sources)
        hosts = {host(s) for s in a.sources}
        if existing is not None:
            # The concert is already in data/: only missing sale data can be proposed, never overwritten
            sale = existing.get("sale") or {}
            missing = {}
            if a.on_sale_at and not sale.get("on_sale_at"):
                missing["on_sale_at"] = a.on_sale_at
            if a.presales and not sale.get("presales"):
                missing["presales"] = _sale_record(a, today)["presales"]
            if not missing:
                reject("duplicate")
                continue
            if not has_official and norm(a.city) != norm(existing.get("city")):
                reject("single_source", "city does not match")
                continue
            try:  # same rules as data/: --write must never leave an invalid band file
                _optional_sale({"sale": _merged_sale(sale, missing, a.sources, today.isoformat())},
                               dt.date.fromisoformat(a.date), existing.get("time"), 1)
            except ValueError as error:
                reject("invalid", str(error))
                continue
            proposals.append({
                "kind": "sale_update", "slug": slug, "date": a.date, "sale": missing, "sources": a.sources,
                "priority": _priority(a.on_sale_at, today), "on_sale_at": a.on_sale_at,
            })
            continue
        if len(hosts) < 2 or not has_official:
            reject("single_source", ", ".join(sorted(hosts)))
            continue
        if not a.on_sale_at and not a.presales:
            reject("no_sale_info")
            continue
        official_url = next(s for s in a.sources if _in_hosts(host(s), official))
        record = {
            "date": a.date, "time": a.time, "city": a.city, "venue": a.venue, "ticket_url": None,
            "source": official_url, "confirmed_by": [s for s in a.sources if s != official_url],
            "checked_on": today.isoformat(), "ticket_note": "not_on_sale_yet", "sale": _sale_record(a, today),
        }
        record["sale"]["source"] = official_url
        try:
            _concert_from_dict(record, 1)
            if not SLUG_PATTERN.fullmatch(slugify(a.artist)):
                raise ValueError("invalid slug")
        except ValueError as error:
            reject("invalid", str(error))
            continue
        proposals.append({
            "kind": "new_concert" if slug else "new_band", "slug": slug or slugify(a.artist), "name": a.artist,
            "style_note": "provisional style 'pop': fix it before merging", "concert": record, "sources": a.sources, "priority": _priority(a.on_sale_at, today), "on_sale_at": a.on_sale_at,
        })
    proposals.sort(key=lambda p: (p["on_sale_at"] is None, p["on_sale_at"] or ""))
    return proposals, rejected


# --- Run ---

def run(today, bands, tm_data=(), pages=(), key_present=True, official_hosts=()):
    """tm_data: parsed Discovery responses; pages: (url, html)."""
    announcements = []
    for data in tm_data:
        announcements += from_ticketmaster(tm.parse(data))
    for url, html in pages:
        announcements += from_page(html, url)
    proposals, rejected = evaluate(announcements, bands, today, official_hosts)
    notes = [] if key_present else [f"{tm.KEY_ENV} missing: Ticketmaster skipped, radar runs with the other sources"]
    return {"today": today.isoformat(), "proposals": proposals, "rejected": rejected, "notes": notes}


def to_markdown(report):
    lines = [f"# Radar de anuncios ({report['today']})", ""]
    for n in report["notes"]:
        lines.append(f"- Aviso: {n}")
    for p in report["proposals"]:
        mark = "ALTA PRIORIDAD" if p["priority"] == "high" else "normal"
        lines.append(f"- [{mark}] {p['kind']} {p['slug']} ({p.get('date') or p['concert']['date']}) venta: {p['on_sale_at'] or 'sin fecha'}")
    if any(p["kind"] == "new_band" for p in report["proposals"]):
        lines.append("- Aviso: los grupos nuevos llevan el estilo 'pop' provisional; corregirlo antes de fusionar")
    for r in report["rejected"]:
        lines.append(f"- Rechazado ({r['reason']}): {r['artist']} {r['date']}")
    return "\n".join(lines) + "\n"


def write_proposals(report, data_dir):
    """Applies the proposals to data/ (only with --write). Never overwrites existing sale data."""
    for p in report["proposals"]:
        if re.search(r"http://", json.dumps(p)):
            continue  # never write non-https URLs
        path = Path(data_dir) / f"{p['slug']}.json"
        if p["kind"] == "new_band" and not path.exists():
            record = {"slug": p["slug"], "name": p["name"], "styles": {"primary": "pop", "secondary": []},
                      "updated_on": report["today"], "sources": p["sources"], "concerts": [p["concert"]]}
        else:
            record = json.loads(path.read_text(encoding="utf-8"))
            if p["kind"] != "sale_update":  # a new band's second date finds the file already written
                if p["concert"]["date"] not in {c.get("date") for c in record["concerts"]}:
                    record["concerts"].append(p["concert"])
            else:
                for c in record["concerts"]:
                    if c.get("date") == p["date"]:
                        c["sale"] = _merged_sale(c.get("sale"), p["sale"], p["sources"], report["today"])
            record["updated_on"] = report["today"]
            known = record.setdefault("sources", [])
            known += [s for s in p["sources"] if s not in known]
        path.write_text(json.dumps(record, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main(argv=None, environ=None, opener=None):
    parser = argparse.ArgumentParser(prog="src.radar")
    parser.add_argument("--offline", help="directory with tm_*.json and pages.json (url -> html file); no network")
    parser.add_argument("--today", help="YYYY-MM-DD (default: today in Madrid)")
    parser.add_argument("--data", default=str(DATA_DIR / "bands"))
    parser.add_argument("--out")
    parser.add_argument("--md")
    parser.add_argument("--write", action="store_true", help="apply proposals to the data directory")
    args = parser.parse_args(argv)
    today = dt.date.fromisoformat(args.today) if args.today else dt.datetime.now(tm.MADRID).date()
    config = load_sources()
    tm_data, pages, key, notes_extra = [], [], tm.api_key(environ), []
    if args.offline:
        folder = Path(args.offline)
        tm_data = [json.loads(p.read_text(encoding="utf-8")) for p in sorted(folder.glob("tm_*.json"))]
        index = folder / "pages.json"
        mapping = json.loads(index.read_text(encoding="utf-8")) if index.exists() else {}
        pages = [(u, (folder / f).read_text(encoding="utf-8")) for u, f in mapping.items()]
        key = key or "offline"
    else:
        if key:
            try:
                tm_data = [json.loads(source_reader.fetch(tm.build_url(key, today), opener))]
            except (OSError, ValueError):
                notes_extra.append("Ticketmaster request failed: skipped")
        for url in config["pages"]:
            try:
                pages.append((url, source_reader.fetch(url, opener)))
            except (OSError, ValueError):
                continue
    report = run(today, load_data(args.data), tm_data, pages, bool(key), config["official_hosts"])
    report["notes"] += notes_extra
    if args.out:
        Path(args.out).write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if args.md:
        Path(args.md).write_text(to_markdown(report), encoding="utf-8")
    if args.write:
        write_proposals(report, args.data)
    print(to_markdown(report), end="")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
