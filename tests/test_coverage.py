"""Cobertura de hora, precio y entradas de los conciertos futuros (BOLO-62)."""
import datetime as dt

from src.coverage import compute_coverage, pending_fields

TODAY = dt.date(2026, 12, 4)


def concert(**kw):
    base = {"date": "2027-03-13", "city": "Zaragoza", "venue": "Sala"}
    base.update(kw)
    return base


def price(checked_on="2026-12-01"):
    return {"min": 10, "currency": "EUR", "source": "https://t.example/p", "checked_on": checked_on}


def band(*concerts, slug="a"):
    return {"slug": slug, "concerts": list(concerts)}


def full(**kw):
    return concert(**{"time": "21:00", "price": price(), "ticket_url": "https://t.example/x", **kw})


def test_empty():
    cov = compute_coverage([], TODAY)
    assert cov["total"] == 0 and cov["complete"] == 0
    assert cov["rates"] == {"withTime": 0.0, "withPrice": 0.0, "withTickets": 0.0, "complete": 0.0}


def test_partial_and_past_ignored():
    bands = [band(full(), concert(time="20:00"), concert(date="2026-01-01", time="20:00")),
             band(concert(ticket_url="https://t.example/y"), slug="b")]
    cov = compute_coverage(bands, TODAY)
    assert (cov["total"], cov["withTime"], cov["withPrice"], cov["withTickets"], cov["complete"]) == (3, 2, 1, 2, 1)
    assert cov["rates"]["complete"] == round(1 / 3, 4)


def test_stale_price_does_not_count_and_boundary():
    cov = compute_coverage([band(full(price=price("2026-11-01")), full(price=price("2026-11-20")))], TODAY)
    assert cov["withPrice"] == 1  # 14 days old still counts; 33 does not


def test_broken_and_mismatch_tickets_do_not_count():
    check = lambda s: {"state": s, "checked_on": "2026-12-01", "source": "https://t.example/x"}
    cov = compute_coverage([band(full(ticket_check=check("broken")), full(ticket_check=check("mismatch")),
                                 full(ticket_check=check("ok")))], TODAY)
    assert cov["withTickets"] == 1 and cov["complete"] == 1


def test_event_in_progress_counts_as_future():
    assert compute_coverage([band(concert(date="2026-12-01", date_end="2026-12-06"))], TODAY)["total"] == 1


def test_pending_fields():
    pend = pending_fields([band(full(), concert(time="20:00"))], TODAY)
    assert pend == [{"band": "a", "date": "2027-03-13", "missing": ["price", "tickets"]}]
