"""apply_verification: pure function that returns the updated concert dict."""
import copy
import datetime as dt
import itertools

import pytest

from src.ticketing import PRICE_STALE_AFTER_DAYS, TicketInfo, apply_verification

TODAY = dt.date(2026, 12, 4)
URL = "https://woutick.com/es/entradas/x"


def concert(**kw):
    base = {"date": "2027-03-13", "city": "Zaragoza", "venue": "Sala Lopez", "ticket_url": URL,
            "source": "https://example.org/a", "checked_on": "2026-12-01"}
    base.update(kw)
    return base


def info(**kw):
    base = dict(date="2027-03-13", city="Zaragoza", venue="Sala Lopez")
    base.update(kw)
    return TicketInfo(**base)


def price(checked_on="2026-12-01", **kw):
    return {"min": 10, "max": None, "currency": "EUR", "fees_included": None, "door_min": None,
            "source": "https://example.org/old", "checked_on": checked_on, **kw}


def test_broken_link_marks_broken_and_keeps_price_and_status():
    c = concert(price=price(), status="sold_out")
    out = apply_verification(c, info(), False, TODAY)
    assert out["ticket_check"] == {"state": "broken", "availability": None, "checked_on": "2026-12-04", "source": URL}
    assert out["price"] == c["price"] and out["status"] == "sold_out"


def test_mismatch_marks_mismatch_and_keeps_price():
    c = concert(price=price())
    out = apply_verification(c, info(city="Madrid", price_min=99.0, availability="sold_out"), True, TODAY)
    assert out["ticket_check"]["state"] == "mismatch"
    assert out["price"] == c["price"] and "status" not in out


def test_ok_with_price_sets_source_and_checked_on():
    out = apply_verification(concert(), info(price_min=12.0, price_max=15.0, fees_included=False), True, TODAY)
    assert out["ticket_check"] == {"state": "ok", "availability": None, "checked_on": "2026-12-04", "source": URL}
    assert out["price"] == {"min": 12.0, "max": 15.0, "currency": "EUR", "fees_included": False,
                            "door_min": None, "fees": None, "source": URL, "checked_on": "2026-12-04"}


def test_fees_included_only_if_the_page_says_so():
    out = apply_verification(concert(), info(price_min=12.0), True, TODAY)
    assert out["price"]["fees_included"] is None


def test_ok_without_price_keeps_fresh_old_price():
    c = concert(price=price(checked_on="2026-11-25"))
    assert apply_verification(c, info(), True, TODAY)["price"] == c["price"]


def test_ok_without_price_drops_stale_old_price():
    old = (TODAY - dt.timedelta(days=PRICE_STALE_AFTER_DAYS + 1)).isoformat()
    assert "price" not in apply_verification(concert(price=price(checked_on=old)), info(), True, TODAY)


def test_availability_updates_status():
    for availability in ("sold_out", "cancelled", "postponed"):
        assert apply_verification(concert(), info(availability=availability), True, TODAY)["status"] == availability


def test_on_sale_clears_a_stale_sold_out_but_keeps_free():
    assert "status" not in apply_verification(concert(status="sold_out"), info(availability="on_sale"), True, TODAY)
    assert apply_verification(concert(status="free"), info(availability="on_sale"), True, TODAY)["status"] == "free"


def test_not_on_sale_yet_is_not_persisted():
    out = apply_verification(concert(), info(availability="not_on_sale_yet"), True, TODAY)
    assert "status" not in out


def test_unverifiable_leaves_the_concert_untouched():
    c = concert(price=price())
    assert apply_verification(c, TicketInfo(), True, TODAY) == c


def test_does_not_mutate_input():
    c = concert(price=price())
    before = copy.deepcopy(c)
    apply_verification(c, info(price_min=5.0), True, TODAY)
    assert c == before


def test_never_a_price_without_source_and_checked_on():
    prices = [None, price(), price(checked_on="2020-01-01"), {"min": 5}, {"min": 5, "source": URL},
              {"min": 5, "checked_on": "2026-12-01"}]
    infos = [info(), info(price_min=9.0), info(city="Madrid", price_min=9.0), TicketInfo(), info(availability="sold_out")]
    for old, extracted, ok in itertools.product(prices, infos, (True, False)):
        c = concert() if old is None else concert(price=old)
        out = apply_verification(c, extracted, ok, TODAY)
        if out.get("price") is not None:
            assert out["price"].get("source") and out["price"].get("checked_on")


# --- BOLO-82: door_min and fees ---

def test_price_rewrite_keeps_door_min_and_writes_fees():
    old = price(min=25, max=25, door_min=30)
    out = apply_verification(concert(price=old), info(price_min=25.0, price_max=25.0, fees=2.0, fees_included=False),
                             True, TODAY)
    assert out["price"]["door_min"] == 30
    assert out["price"]["fees"] == 2.0
    assert out["price"]["checked_on"] == TODAY.isoformat()


def test_price_rewrite_without_fees_does_not_invent_them():
    out = apply_verification(concert(), info(price_min=20.0, price_max=20.0), True, TODAY)
    assert out["price"]["fees"] is None and out["price"]["door_min"] is None


def test_fresh_price_is_kept_when_page_has_no_price():
    old = price(checked_on="2026-12-04", min=30, max=30, fees=3, fees_included=False)
    out = apply_verification(concert(price=old), info(), True, TODAY)
    assert out["price"] == old


# --- BOLO-102: hora desde la ticketera ---

def test_ok_fills_a_missing_time_but_never_overwrites_one():
    assert apply_verification(concert(), info(time="21:30"), True, TODAY)["time"] == "21:30"
    assert apply_verification(concert(time=None), info(time="21:30"), True, TODAY)["time"] == "21:30"
    assert apply_verification(concert(time="20:00"), info(time="21:30"), True, TODAY)["time"] == "20:00"
    assert "time" not in apply_verification(concert(), info(), True, TODAY)


def test_mismatch_does_not_fill_the_time():
    assert "time" not in apply_verification(concert(), info(city="Madrid", time="21:30"), True, TODAY)


def test_confirmed_and_venue_changed_status_are_kept():
    # BOLO-75: apply_verification only touches sold_out/cancelled/postponed
    for status in ("confirmed", "venue_changed"):
        c = concert(status=status, previous_venue="Otra sala")
        out = apply_verification(c, info(availability="on_sale"), True, TODAY)
        assert out["status"] == status and out["previous_venue"] == "Otra sala"
        assert out["ticket_check"]["state"] == "ok"


# --- Hora y puertas (BOLO-84) ---

def test_fills_doors_and_time_when_missing():
    out = apply_verification(concert(), info(time="21:00", doors="19:30"), True, TODAY)
    assert (out["time"], out["doors"]) == ("21:00", "19:30")


def test_fills_only_doors_when_no_start_time():
    out = apply_verification(concert(), info(doors="19:30"), True, TODAY)
    assert out["doors"] == "19:30" and not out.get("time")


def test_never_overwrites_time_or_doors():
    out = apply_verification(concert(time="20:00", doors="19:00"), info(time="21:00", doors="19:30"), True, TODAY)
    assert (out["time"], out["doors"]) == ("20:00", "19:00")


@pytest.mark.parametrize("ok,extra", [(False, {}), (True, {"city": "Madrid"})])
def test_no_time_or_doors_when_not_verified(ok, extra):
    out = apply_verification(concert(), info(time="21:00", doors="19:30", **extra), ok, TODAY)
    assert "doors" not in out and "time" not in out


# --- BOLO-145 ---

@pytest.mark.parametrize("availability", ["on_sale", "limited", "not_on_sale_yet", "sold_out"])
def test_availability_is_persisted(availability):
    out = apply_verification(concert(), info(availability=availability), True, TODAY)
    assert out["ticket_check"]["availability"] == availability


def test_cancelled_is_not_persisted_as_availability():
    out = apply_verification(concert(), info(availability="cancelled"), True, TODAY)
    assert out["ticket_check"]["availability"] is None and out["status"] == "cancelled"


def test_mismatch_has_no_availability():
    out = apply_verification(concert(), info(city="Madrid", availability="on_sale"), True, TODAY)
    assert out["ticket_check"]["availability"] is None


@pytest.mark.parametrize("availability", ["on_sale", "limited"])
def test_back_on_sale_removes_status_and_records_history(availability):
    old = {"on": "2026-11-01", "change": "date", "from": "a", "to": "b"}
    c = concert(status="sold_out", history=[old])
    out = apply_verification(c, info(availability=availability), True, TODAY)
    assert "status" not in out
    assert out["history"] == [{"on": "2026-12-04", "change": "status", "from": "sold_out", "to": "on_sale"}, old]
    again = apply_verification({**out, "status": "sold_out"}, info(availability=availability), True, TODAY)
    assert len(again["history"]) == 2  # same day: not duplicated


def test_history_is_capped_at_ten():
    c = concert(status="sold_out", history=[{"on": "2026-11-01", "change": "date", "from": str(i), "to": "x"} for i in range(10)])
    out = apply_verification(c, info(availability="on_sale"), True, TODAY)
    assert len(out["history"]) == 10 and out["history"][0]["change"] == "status"


def test_on_sale_at_is_proposed_in_a_minimal_sale():
    out = apply_verification(concert(), info(on_sale_at="2027-01-10T10:00"), True, TODAY)
    assert out["sale"] == {"source": URL, "checked_on": "2026-12-04", "on_sale_at": "2027-01-10T10:00"}


def test_on_sale_at_fills_an_existing_sale_without_a_date():
    sale = {"source": "https://x.example/s", "checked_on": "2026-12-01", "limit_per_person": 4}
    out = apply_verification(concert(sale=sale), info(on_sale_at="2027-01-10T10:00"), True, TODAY)
    assert out["sale"] == {**sale, "on_sale_at": "2027-01-10T10:00"}


def test_on_sale_at_does_not_overwrite_a_different_one():
    sale = {"source": "https://x.example/s", "checked_on": "2026-12-01", "on_sale_at": "2027-01-11T10:00"}
    out = apply_verification(concert(sale=sale), info(on_sale_at="2027-01-10T10:00"), True, TODAY)
    assert out["sale"] == sale


@pytest.mark.parametrize("found", ["2026-12-01T10:00", "2027-03-13T23:59", "2027-04-01T10:00"])
def test_unusable_on_sale_at_is_ignored(found):
    out = apply_verification(concert(), info(on_sale_at=found), True, TODAY)
    assert "sale" not in out
