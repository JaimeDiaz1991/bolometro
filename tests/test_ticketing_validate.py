"""Cross-check of the ticketing page against the concert (pure, no network)."""
import copy

from src.ticketing import TicketInfo, cross_check

CONCERT = {"date": "2027-03-13", "city": "Zaragoza", "venue": "Sala Lopez", "ticket_url": "https://woutick.com/x"}


def info(**kw):
    base = dict(date="2027-03-13", city="Zaragoza", venue="Sala Lopez")
    base.update(kw)
    return TicketInfo(**base)


def test_matches():
    verdict = cross_check(CONCERT, info())
    assert verdict.state == "ok" and verdict.alerts == ()


def test_normalizes_case_and_accents():
    verdict = cross_check({**CONCERT, "city": "M\u00e1laga", "venue": "SALA L\u00d3PEZ"}, info(city="malaga", venue="sala lopez"))
    assert verdict.state == "ok"


def test_containment_tolerance():
    assert cross_check(CONCERT, info(venue="Sala Lopez (Zaragoza)")).state == "ok"
    assert cross_check(CONCERT, info(city="Zaragoza capital")).state == "ok"


def test_different_date_is_mismatch_with_alert():
    verdict = cross_check(CONCERT, info(date="2027-03-14"))
    assert verdict.state == "mismatch"
    alert = verdict.alerts[0]
    assert (alert["field"], alert["expected"], alert["found"]) == ("date", "2027-03-13", "2027-03-14")


def test_different_city_and_venue():
    assert cross_check(CONCERT, info(city="Madrid")).state == "mismatch"
    verdict = cross_check(CONCERT, info(venue="Otro Sitio"))
    assert verdict.state == "mismatch" and verdict.alerts[0]["field"] == "venue"


def test_several_mismatches_give_several_alerts():
    verdict = cross_check(CONCERT, info(date="2027-01-01", city="Madrid"))
    assert {a["field"] for a in verdict.alerts} == {"date", "city"}


def test_missing_page_data_is_unverifiable_not_mismatch():
    assert cross_check(CONCERT, TicketInfo()).state == "unverifiable"
    assert cross_check(CONCERT, TicketInfo(city="Zaragoza")).state == "unverifiable"  # no date


def test_missing_optional_fields_still_ok_with_date():
    assert cross_check(CONCERT, TicketInfo(date="2027-03-13")).state == "ok"


def test_does_not_mutate_the_concert():
    before = copy.deepcopy(CONCERT)
    cross_check(CONCERT, info(date="2000-01-01"))
    assert CONCERT == before


# BOLO-145: ticket_check.availability in the data model
import pytest

from src.concerts import _optional_ticket_check


def _check(**extra):
    return {"ticket_check": {"state": "ok", "checked_on": "2026-12-01", "source": "https://t.example/x", **extra}}


@pytest.mark.parametrize("value", ["on_sale", "limited", "not_on_sale_yet", "sold_out"])
def test_valid_availability(value):
    assert _optional_ticket_check(_check(availability=value), 1).availability == value


def test_missing_or_null_availability_is_none():
    assert _optional_ticket_check(_check(), 1).availability is None
    assert _optional_ticket_check(_check(availability=None), 1).availability is None


@pytest.mark.parametrize("value", ["cancelled", "nope", 3, ""])
def test_invalid_availability_is_rejected(value):
    with pytest.raises(ValueError, match="availability"):
        _optional_ticket_check(_check(availability=value), 1)
