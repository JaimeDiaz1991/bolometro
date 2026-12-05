"""Coordinates of the cities (BOLO-74): format, ranges and coverage of the real data."""
import copy
import json

import pytest

from src.concerts import DATA_DIR, load_bands
from src.venues import DEFAULT_COORDS_FILE, load_venue_coords, missing_cities, validate_venue_coords

SRC = "https://es.wikipedia.org/wiki/Zaragoza"


def city(**kw):
    base = {"city": "Zaragoza", "lat": 41.6488, "lon": -0.8891, "source": SRC}
    base.update(kw)
    return base


def doc(*cities, venues=None):
    out = {"updated_on": "2026-12-05", "cities": list(cities)}
    if venues is not None:
        out["venues"] = venues
    return out


def test_valid():
    validate_venue_coords(doc(city()))


def test_valid_with_venue():
    validate_venue_coords(doc(city(), venues=[{"city": "Zaragoza", "venue": "Sala", "lat": 41.65, "lon": -0.88, "source": SRC}]))


@pytest.mark.parametrize("patch", [
    {"lat": 50.0}, {"lat": 10}, {"lon": 9.0}, {"lon": -30}, {"lat": "41.6"}, {"lat": True},
    {"lat": 41.64881}, {"source": "http://x.example/a"}, {"source": ""}, {"city": ""},
])
def test_invalid_city(patch):
    with pytest.raises(ValueError):
        validate_venue_coords(doc(city(**patch)))


def test_duplicate_city():
    with pytest.raises(ValueError, match="duplicate"):
        validate_venue_coords(doc(city(), city()))


def test_missing_key():
    bad = city()
    del bad["lon"]
    with pytest.raises(ValueError):
        validate_venue_coords(doc(bad))


def test_bad_date_and_root():
    with pytest.raises(ValueError):
        validate_venue_coords({"updated_on": "x", "cities": []})
    with pytest.raises(ValueError):
        validate_venue_coords([])


def test_venue_needs_known_city_and_source():
    venue = {"city": "Nowhere", "venue": "Sala", "lat": 41.65, "lon": -0.88, "source": SRC}
    with pytest.raises(ValueError):
        validate_venue_coords(doc(city(), venues=[venue]))
    with pytest.raises(ValueError):
        validate_venue_coords(doc(city(), venues=[{**venue, "city": "Zaragoza", "source": "http://x"}]))


def test_missing_cities():
    data = doc(city())
    bands = [{"slug": "a", "concerts": [{"city": "Zaragoza"}, {"city": "Madrid"}]}]
    assert missing_cities(data, bands) == ["Madrid"]


def test_does_not_mutate():
    data = doc(city())
    before = copy.deepcopy(data)
    validate_venue_coords(data)
    assert data == before


def test_real_data_is_valid_and_covers_every_city():
    data = load_venue_coords(DEFAULT_COORDS_FILE)
    bands = [json.loads(p.read_text(encoding="utf-8")) for p in sorted((DATA_DIR / "bands").glob("*.json"))]
    assert load_bands()  # the bands themselves are valid
    assert missing_cities(data, bands) == []
