"""Festivals (BOLO-80): format, dates, URLs, slugs and references from concerts."""
import datetime as dt
import json

import pytest

from src.concerts import _concert_from_dict
from src.festivals import DEFAULT_FESTIVALS_FILE, check_festival_refs, load_festivals, validate_festivals

SRC = "https://festival.example/"


def festival(**kw):
    base = {"slug": "vina-rock", "name": "Vina Rock", "city": "Villarrobledo", "venue": "Recinto",
            "start_date": "2027-04-30", "end_date": "2027-05-02", "website": SRC,
            "pass": {"url": SRC + "abono", "price": {"amount": 100, "currency": "EUR"}},
            "checked_on": "2026-12-05", "sources": [SRC]}
    base.update(kw)
    return base


def concert(**kw):
    base = {"date": "2027-05-01", "city": "Villarrobledo", "venue": "Recinto", "source": SRC,
            "checked_on": "2026-12-05", "festival": "vina-rock"}
    base.update(kw)
    return base


def test_valid():
    assert validate_festivals({"festivals": [festival()]})[0].slug == "vina-rock"


def test_valid_minimal():
    f = festival()
    for k in ("pass", "day_tickets_url"):
        f.pop(k, None)
    validate_festivals({"festivals": [f]})


@pytest.mark.parametrize("patch", [
    {"start_date": "2027-05-03"},  # inverted dates
    {"start_date": "30/04/2027"},
    {"website": "http://festival.example/"},
    {"pass": {"url": "http://x.example/", "price": {"amount": 1, "currency": "EUR"}}},
    {"day_tickets_url": "http://x.example/"},
    {"slug": "Vina Rock"},
    {"name": ""},
    {"sources": []},
    {"sources": ["http://x.example"]},
])
def test_invalid(patch):
    with pytest.raises(ValueError):
        validate_festivals({"festivals": [festival(**patch)]})


def test_duplicate_slug():
    with pytest.raises(ValueError, match="duplicate"):
        validate_festivals({"festivals": [festival(), festival()]})


def test_concert_festival_slug_format():
    assert _concert_from_dict(concert(), 1).festival == "vina-rock"
    assert _concert_from_dict(concert(festival=None), 1).festival is None
    with pytest.raises(ValueError):
        _concert_from_dict(concert(festival="Mal Slug"), 1)


def test_refs_ok():
    check_festival_refs([_concert_from_dict(concert(), 1)], validate_festivals({"festivals": [festival()]}))


def test_refs_unknown_festival():
    with pytest.raises(ValueError, match="unknown festival"):
        check_festival_refs([_concert_from_dict(concert(), 1)], [])


def test_refs_out_of_range():
    c = _concert_from_dict(concert(date="2027-06-01"), 1)
    with pytest.raises(ValueError, match="outside"):
        check_festival_refs([c], validate_festivals({"festivals": [festival()]}))


def test_real_file_is_valid():
    assert DEFAULT_FESTIVALS_FILE.exists()
    load_festivals()


def test_real_data_festival_refs():
    from src.concerts import load_bands
    concerts = [c for _, cs in load_bands().values() for c in cs]
    check_festival_refs(concerts, load_festivals())


def test_pass_price_invalid():
    with pytest.raises(ValueError):
        validate_festivals({"festivals": [{**festival(), "pass": {"url": "https://x.example/", "price": {"amount": -1, "currency": "EUR"}}}]})
