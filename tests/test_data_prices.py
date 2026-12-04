"""Regression BOLO-82: concerts whose ticketing publishes the price must carry it (read in browser on 2026-12-04)."""
import json
from pathlib import Path

import pytest

BANDS = Path(__file__).resolve().parent.parent / "data" / "bands"

# (band, date, city) -> (min, fees, door_min)
EXPECTED = {
    ("lagwagon", "2027-02-16", "Vitoria-Gasteiz"): (30, 3, None),
    ("lagwagon", "2027-02-17", "Santiago de Compostela"): (30, 3, None),
    ("lagwagon", "2027-02-20", "Madrid"): (30, 3, None),
    ("lagwagon", "2027-02-21", "Barcelona"): (30, 3, None),
    ("talco", "2027-02-27", "Madrid"): (25, 2, 30),
    ("talco", "2027-03-12", "Santiago de Compostela"): (25, 2, None),
    ("talco", "2027-04-22", "Zaragoza"): (25, 2, None),
    ("talco", "2027-04-23", "Barcelona"): (25, 2, None),
    ("ginebras", "2027-02-19", "Pamplona"): (27.5, None, None),
    ("ginebras", "2027-02-20", "Bilbao"): (27.5, None, None),
    ("ginebras", "2027-02-26", "Zaragoza"): (27.5, None, None),
    ("ginebras", "2027-04-23", "Murcia"): (27.5, None, None),
    ("ginebras", "2027-03-04", "Madrid"): (33, None, None),
    ("ginebras", "2027-03-05", "Madrid"): (33, None, None),
}


def concert_of(band, date, city):
    data = json.loads((BANDS / f"{band}.json").read_text(encoding="utf-8"))
    found = [c for c in data["concerts"] if c["date"] == date and c["city"] == city]
    assert len(found) == 1
    return found[0]


@pytest.mark.parametrize("key", EXPECTED)
def test_price_present(key):
    low, fees, door = EXPECTED[key]
    c = concert_of(*key)
    p = c["price"]
    assert (p["min"], p["max"], p["currency"]) == (low, low, "EUR")
    assert p["fees"] == fees and p["door_min"] == door
    assert p["fees_included"] is (False if fees else None)
    assert p["source"] == c["ticket_url"]
    assert p["checked_on"] == "2026-12-04"


def test_lagwagon_madrid_stays_sold_out():
    assert concert_of("lagwagon", "2027-02-20", "Madrid")["status"] == "sold_out"
