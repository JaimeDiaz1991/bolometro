"""Ticket monitor: checks the tickets link of every upcoming concert and reports (standard library only).

    python3 -m src.ticket_monitor [--offline DIR | --online] [--json] [--write] [--report FILE] [--only-hot] [--today D]

Offline (default): reads the saved page DIR/<band-slug>_<YYYY-MM-DD>.html; a concert without a saved page is skipped.
Online: one GET per URL, with timeout, a generic User-Agent and a pause between requests. Manual and opt-in:
check the terms of use and robots.txt of every ticketing site before automating it.
Entradas.com blocks automated reads: online it is not fetched and is reported as unverified.
Affiliate links are unwrapped (ticketing.unwrap_affiliate) before fetching. Without --write it only reports; with --write it applies ticketing.apply_verification to the data files.
"""
import argparse
import datetime as dt
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

from src.coverage import compute_coverage, pending_fields
from urllib.parse import urlparse

from dataclasses import replace

from src.ticketing import (PRICE_STALE_AFTER_DAYS, apply_verification, cross_check, detect_provider, extract,
                           is_price_fresh, unwrap_affiliate)

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DATA_DIR = ROOT / "data" / "bands"
FETCH_TIMEOUT = 15  # seconds
PAUSE_BETWEEN_REQUESTS = 2  # seconds
PRICE_EXPIRY_WARN_DAYS = 7  # warn this many days before a price stops being "current"
MANUAL_PROVIDERS = ("hfmn_crew", "entradas_com")  # prices that need a hand-saved page or an aggregator
NOT_FETCHED_PROVIDERS = ("entradas_com",)  # never requested online: a timeout would look like a broken link
# Reasons that explain a missing price (besides a sold out / cancelled / postponed status)
NO_PRICE_NOTES = ("free", "door_only", "not_on_sale_yet")
NO_PRICE_STATUSES = ("sold_out", "cancelled", "postponed")
HOT_WINDOW_HOURS = 72  # --only-hot: sale moments within this many hours of today
HOT_SOLD_OUT_DAYS = 14  # --only-hot: sold out concerts happening within this many days
# How buyable each availability is (the most buyable one wins across channels)
AVAILABILITY_RANK = {"on_sale": 4, "limited": 3, "not_on_sale_yet": 2, "sold_out": 1}
USER_AGENT = "BolometroMonitor/1.0 (concert data check)"


def fetch(url):
    """(url_ok, html). A 403 gives (None, ""): the site rejects the monitor, so the link is unverified.

    Any other network or HTTP error gives (False, "")."""
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(request, timeout=FETCH_TIMEOUT) as response:
            if response.status >= 400:
                return False, ""
            return True, response.read().decode("utf-8", errors="replace")
    except urllib.error.HTTPError as error:
        return (None if error.code == 403 else False), ""
    except Exception:  # timeouts, DNS, HTTP errors, bad URLs...
        return False, ""


def _pct(part, total):
    return round(100 * part / total, 1) if total else 0.0


def load_bands(data_dir):
    """Raw band dicts of the data folder (the coverage counts also concerts without ticket_url)."""
    return [json.loads(p.read_text(encoding="utf-8")) for p in sorted(Path(data_dir).glob("*.json"))]


def no_ticket_info(bands, today):
    """Upcoming concerts with neither ticket_url nor ticket_note: [{band, date}]."""
    iso = today.isoformat()
    return [{"band": b["slug"], "date": c["date"]} for b in bands for c in b.get("concerts", [])
            if (c.get("date_end") or c["date"]) >= iso and not c.get("ticket_url") and not c.get("ticket_note")]


def _host(url):
    host = (urlparse(str(url or "")).hostname or "").lower()
    return host[4:] if host.startswith("www.") else host


def _upcoming(bands, today):
    iso = today.isoformat()
    return [(b, c) for b in bands for c in b.get("concerts", []) if (c.get("date_end") or c["date"]) >= iso]


def expiring_prices(bands, today):
    """Upcoming concerts whose price stops being current within PRICE_EXPIRY_WARN_DAYS (or already did).

    Aggregator/manual prices (source host different from the ticket_url, or a manual provider) come first."""
    found = []
    for band, c in _upcoming(bands, today):
        p = c.get("price")
        try:
            checked = dt.date.fromisoformat(p["checked_on"]) if isinstance(p, dict) else None
        except (KeyError, TypeError, ValueError):
            checked = None
        if checked is None:
            continue
        expires = checked + dt.timedelta(days=PRICE_STALE_AFTER_DAYS)
        days_left = (expires - today).days
        if days_left > PRICE_EXPIRY_WARN_DAYS:
            continue
        provider = detect_provider(c.get("ticket_url"))
        aggregator = _host(p.get("source")) != _host(c.get("ticket_url")) or provider in MANUAL_PROVIDERS
        found.append({"band": band["slug"], "date": c["date"], "provider": provider, "source": p.get("source"),
                      "expires_on": expires.isoformat(), "days_left": days_left,
                      "expired": not is_price_fresh(p, today), "aggregator": aggregator})
    return sorted(found, key=lambda e: (not e["aggregator"], e["days_left"], e["band"], e["date"]))


def no_price_info(bands, today):
    """Upcoming concerts with ticket_url but no price and no reason (ticket_note or status): [{band, date}]."""
    return [{"band": b["slug"], "date": c["date"]} for b, c in _upcoming(bands, today)
            if c.get("ticket_url") and not c.get("price")
            and c.get("ticket_note") not in NO_PRICE_NOTES and c.get("status") not in NO_PRICE_STATUSES]


def doors_only(bands, today):
    """Upcoming concerts with doors but no start time (the front shows only «Puertas HH:MM»): [{band, date, doors}]."""
    return [{"band": b["slug"], "date": c["date"], "doors": c["doors"]} for b, c in _upcoming(bands, today)
            if c.get("doors") and not c.get("time")]


def channel_urls(concert):
    """Extra official channels worth fetching: https URLs of sale.channels with a known provider, not repeated."""
    seen = {concert.get("ticket_url")}
    found = []
    for channel in (concert.get("sale") or {}).get("channels") or []:
        url = unwrap_affiliate(channel.get("url")) if isinstance(channel, dict) else None
        provider = detect_provider(url) if url else None
        if provider and provider not in NOT_FETCHED_PROVIDERS and url not in seen:
            seen.add(url)
            found.append(url)
    return found


def aggregate_availability(main, others):
    """Availability across channels. main/others: availability of each checked channel (None = unknown).

    The most buyable wins. sold_out only if every checked channel says so. Unknown ones are skipped."""
    values = [v for v in [main, *others] if v in AVAILABILITY_RANK]
    if not values:
        return main
    return max(values, key=AVAILABILITY_RANK.get)


def _moment(value):
    try:
        return dt.datetime.fromisoformat(value) if isinstance(value, str) else None
    except ValueError:
        return None


def hot_concert(concert, today):
    """Concerts worth rechecking every day: a sale moment near, limited tickets or a sold out show soon."""
    start = dt.datetime.combine(today, dt.time())
    sale = concert.get("sale") or {}
    moments = [sale.get("on_sale_at")]
    for presale in sale.get("presales") or []:
        moments += [presale.get("starts_at"), presale.get("registration_ends_at")]
    for value in moments:
        moment = _moment(value)
        if moment and abs(moment - start) <= dt.timedelta(hours=HOT_WINDOW_HOURS):
            return True
    if (concert.get("ticket_check") or {}).get("availability") == "limited":
        return True
    if concert.get("status") == "sold_out":
        date = _moment(concert.get("date"))
        return bool(date and 0 <= (date - start).days <= HOT_SOLD_OUT_DAYS)
    return False


def build_report(results, bands=None, today=None, only_hot=False):
    """Aggregates the per-concert results into the monitor report (a JSON-serializable dict).

    With `bands` and `today` it adds `coverage` (time, price, tickets) and `pending` (fields to confirm)."""
    total = len(results)
    valid = sum(1 for r in results if r["url_ok"] and r["verdict"] != "mismatch")
    fresh = sum(1 for r in results if r["price_fresh"])
    availability = {}
    for r in results:
        key = r["availability"] or "unknown"
        availability[key] = availability.get(key, 0) + 1
    extra = {}
    if bands is not None and today is not None:
        extra = {"coverage": compute_coverage(bands, today), "pending": pending_fields(bands, today),
                 "no_ticket_info": no_ticket_info(bands, today),
                 "expiring_prices": expiring_prices(bands, today), "no_price": no_price_info(bands, today),
                 "doors_only": doors_only(bands, today)}
    return {
        **extra,
        "total": total,
        "link_valid_pct": _pct(valid, total),
        "price_verified_pct": _pct(fresh, total),
        "availability": availability,
        "only_hot": only_hot,
        "back_on_sale": [{k: r[k] for k in ("band", "date", "channel")} for r in results if r.get("back_on_sale")],
        "on_sale_mismatch": [{k: r[k] for k in ("band", "date", "expected", "found")}
                             for r in results if r.get("on_sale_mismatch")],
        "alerts": [alert for r in results for alert in r["alerts"]],
    }


def render_text(report):
    lines = [
        f"Concerts checked: {report['total']}",
        f"Valid link: {report['link_valid_pct']}%",
        f"Verified price: {report['price_verified_pct']}%",
        "Availability: " + (", ".join(f"{k}={v}" for k, v in sorted(report["availability"].items())) or "-"),
        f"Alerts: {len(report['alerts'])}",
    ]
    if report.get("only_hot"):
        lines.append("Mode: only hot concerts")
    back = report.get("back_on_sale", [])
    if back:
        lines.append(f"Back on sale: {len(back)}")
        lines += [f"- {b['band']} {b['date']}: {b['channel']}" for b in back]
    mismatch = report.get("on_sale_mismatch", [])
    if mismatch:
        lines.append(f"on_sale_at differs from the page: {len(mismatch)}")
        lines += [f"- {m['band']} {m['date']}: data {m['expected']}, page {m['found']}" for m in mismatch]
    cov = report.get("coverage")
    if cov:
        pct = lambda key: f"{cov[key]}/{cov['total']} ({round(100 * cov['rates'][key], 1)}%)"
        lines += [f"Coverage of upcoming concerts: {cov['total']}",
                  f"- With time: {pct('withTime')}", f"- With current price: {pct('withPrice')}",
                  f"- With tickets: {pct('withTickets')}", f"- Complete: {pct('complete')}"]
    pending = report.get("pending", [])
    if pending:
        lines.append(f"Fields to confirm: {len(pending)}")
        lines += [f"- {p['band']} {p['date']}: {', '.join(p['missing'])}" for p in pending]
    missing = report.get("no_ticket_info", [])
    if missing:
        lines.append(f"Without ticket_url or ticket_note: {len(missing)}")
        lines += [f"- {m['band']} {m['date']}" for m in missing]
    expiring = report.get("expiring_prices")
    if expiring is not None:
        lines.append(f"Prices expiring within {PRICE_EXPIRY_WARN_DAYS} days: {len(expiring)}")
        lines += [f"- {e['band']} {e['date']}: {'expired' if e['expired'] else 'expires'} {e['expires_on']}"
                  f" ({e['days_left']} days){' [aggregator/manual]' if e['aggregator'] else ''}" for e in expiring]
    no_price = report.get("no_price")
    if no_price is not None:
        lines.append(f"Upcoming without price or reason: {len(no_price)}")
        lines += [f"- {m['band']} {m['date']}" for m in no_price]
    lines += [f"- [{a['kind']}] {a['band']} {a['date']}: {a['detail']}" for a in report["alerts"]]
    return "\n".join(lines) + "\n"


def verify_concert(band, concert, url_ok, html, today, channel_pages=()):
    """(updated concert dict, result for the report).

    url_ok None (403 or provider not fetched): ticket_check, price and status stay as they are.
    channel_pages: (url, url_ok, html) of the other official channels; only used for the availability."""
    info = extract(html, concert["ticket_url"]) if url_ok else None
    others, unchecked = [], 0
    for url, ok, page in channel_pages:
        if ok:
            others.append(extract(page, url).availability)
        elif ok is None:
            unchecked += 1  # 403: not checked, never counts as sold out
    if info and others:
        info = replace(info, availability=aggregate_availability(info.availability, others))
    if info and unchecked and info.availability == "sold_out":
        info = replace(info, availability=None)
    if url_ok is None:
        updated = concert
    elif info:
        updated = apply_verification(concert, info, url_ok, today)
    else:
        updated = apply_verification(concert, extract("", None), False, today)
    verdict = cross_check(concert, info).state if info else "unverifiable"
    alerts = []
    where = {"band": band, "date": concert["date"]}
    if url_ok is None:
        skipped = detect_provider(concert["ticket_url"]) in NOT_FETCHED_PROVIDERS
        reason = "manual provider, not fetched" if skipped else "HTTP 403, not checked"
        alerts.append({**where, "kind": "unverified", "detail": f"{reason}: {concert['ticket_url']}"})
    elif not url_ok:
        alerts.append({**where, "kind": "broken_link", "detail": f"unreachable: {concert['ticket_url']}"})
    elif verdict == "mismatch":
        for a in cross_check(concert, info).alerts:
            alerts.append({**where, "kind": "mismatch",
                           "detail": f"{a['field']}: expected {a['expected']}, found {a['found']}"})
    for warning in (info.warnings if info else ()):
        alerts.append({**where, "kind": "warning", "detail": warning})
    result = {
        **where, "ticket_url": concert["ticket_url"], "url_ok": url_ok, "verdict": verdict, "alerts": alerts,
        "availability": info.availability if info else None,
        "price_fresh": is_price_fresh(updated.get("price"), today),
    }
    if concert.get("status") == "sold_out" and updated.get("status") != "sold_out" and updated is not concert:
        result["back_on_sale"] = True
        result["channel"] = _host(concert["ticket_url"])
    expected = (concert.get("sale") or {}).get("on_sale_at")
    if info and verdict == "ok" and expected and info.valid_from and expected != info.valid_from:
        result.update(on_sale_mismatch=True, expected=expected, found=info.valid_from)
    return updated, result


def run(data_dir, today, offline=None, write=False, fetcher=fetch, pause=PAUSE_BETWEEN_REQUESTS, only_hot=False):
    """Checks every upcoming concert with a ticket_url. Returns the list of results."""
    results = []
    requests_done = False
    for path in sorted(Path(data_dir).glob("*.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        changed = False
        for index, original in enumerate(data.get("concerts", [])):
            if not original.get("ticket_url") or (original.get("date_end") or original["date"]) < today.isoformat():
                continue
            if only_hot and not hot_concert(original, today):
                continue
            # The affiliate wrapper is removed before fetching and saving
            concert = {**original, "ticket_url": unwrap_affiliate(original["ticket_url"])}
            if offline is not None:
                page = Path(offline) / f"{data['slug']}_{concert['date']}.html"
                if not page.exists():
                    continue
                url_ok, html = True, page.read_text(encoding="utf-8")
            elif detect_provider(concert["ticket_url"]) in NOT_FETCHED_PROVIDERS:
                url_ok, html = None, ""
            else:
                if requests_done:
                    time.sleep(pause)
                requests_done = True
                url_ok, html = fetcher(concert["ticket_url"])
            channel_pages = []
            for url in channel_urls(concert):
                if offline is not None:
                    page = Path(offline) / f"{data['slug']}_{concert['date']}_{detect_provider(url)}.html"
                    if page.exists():
                        channel_pages.append((url, True, page.read_text(encoding="utf-8")))
                    continue
                if requests_done:
                    time.sleep(pause)
                requests_done = True
                channel_pages.append((url, *fetcher(url)))
            updated, result = verify_concert(data["slug"], concert, url_ok, html, today, channel_pages)
            results.append(result)
            if updated != original:
                data["concerts"][index] = updated
                changed = True
        if write and changed:
            path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return results


def main(argv=None):
    parser = argparse.ArgumentParser(description="Checks the tickets links of the upcoming concerts.")
    source = parser.add_mutually_exclusive_group()
    source.add_argument("--offline", metavar="DIR", help="folder with the saved pages <slug>_<date>.html")
    source.add_argument("--online", action="store_true", help="fetch the pages (manual, opt-in)")
    parser.add_argument("--data-dir", default=str(DEFAULT_DATA_DIR))
    parser.add_argument("--json", action="store_true", help="JSON output instead of text")
    parser.add_argument("--write", action="store_true", help="apply the verification to the data files")
    parser.add_argument("--report", metavar="FILE", help="also write the report to this file (e.g. notas/monitor-entradas.md)")
    parser.add_argument("--only-hot", action="store_true",
                        help="only concerts with a sale moment within 72 h, limited tickets or sold out within 14 days")
    parser.add_argument("--today", help="YYYY-MM-DD (default: today)")
    args = parser.parse_args(argv)
    if not args.online and not args.offline:
        parser.error("choose --offline DIR or --online")

    today = dt.date.fromisoformat(args.today) if args.today else dt.date.today()
    results = run(args.data_dir, today, offline=args.offline, write=args.write, only_hot=args.only_hot)
    report = build_report(results, load_bands(args.data_dir), today, only_hot=args.only_hot)
    output = json.dumps(report, indent=2, ensure_ascii=False) + "\n" if args.json else render_text(report)
    if args.report:
        Path(args.report).write_text(f"# Ticket monitor {today.isoformat()}\n\n{render_text(report)}", encoding="utf-8")
    sys.stdout.write(output)
    return 0


if __name__ == "__main__":
    sys.exit(main())
