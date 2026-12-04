"""Cobertura de datos de los conciertos futuros: hora, precio vigente y entradas (solo stdlib).

Same definition as `buildCoverage` in worker/metrics.js (the tests on both sides share cases).
"""
from src.ticketing import is_price_fresh

BAD_CHECKS = ("broken", "mismatch")


def _upcoming(bands, today):
    iso = today.isoformat()
    for band in bands:
        for concert in band.get("concerts", []):
            if (concert.get("date_end") or concert["date"]) >= iso:
                yield band["slug"], concert


def _flags(concert, today):
    check = concert.get("ticket_check")
    state = check.get("state") if isinstance(check, dict) else None
    return {
        "time": bool(concert.get("time")),
        "price": is_price_fresh(concert.get("price"), today),
        # tickets: link present and not marked broken or mismatching
        "tickets": bool(concert.get("ticket_url")) and state not in BAD_CHECKS,
    }


def _rate(part, total):
    return round(part / total, 4) if total else 0.0


def compute_coverage(bands, today):
    flags = [_flags(c, today) for _, c in _upcoming(bands, today)]
    total = len(flags)
    count = lambda key: sum(1 for f in flags if f[key])
    complete = sum(1 for f in flags if all(f.values()))
    out = {"total": total, "withTime": count("time"), "withPrice": count("price"),
           "withTickets": count("tickets"), "complete": complete}
    out["rates"] = {k: _rate(out[k], total) for k in ("withTime", "withPrice", "withTickets", "complete")}
    return out


def pending_fields(bands, today):
    """Upcoming concerts missing some field: [{band, date, missing: [...]}]."""
    pending = []
    for slug, concert in _upcoming(bands, today):
        missing = [k for k, ok in _flags(concert, today).items() if not ok]
        if missing:
            pending.append({"band": slug, "date": concert["date"], "missing": missing})
    return pending
