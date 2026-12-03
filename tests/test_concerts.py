"""Tests for the model and validation of the concert data (data/*.json)."""
import datetime as dt
import json
import re
from pathlib import Path

import pytest

from src.concerts import Concert, Price, load_concerts

ROOT = Path(__file__).resolve().parent.parent
DATA_FILES = sorted((ROOT / "data").glob("*.json"))

METADATA = {
    "artist": "Itaca Band",
    "updated_on": "2026-12-02",
    "sources": ["https://example.org/agenda"],
}

ROOT_KEYS = {"artist", "updated_on", "sources", "concerts"}
CONCERT_KEYS = {"date", "time", "doors", "city", "venue", "ticket_url", "source", "checked_on", "status", "price"}


# --- Loading ---

def write_json(tmp_path, concerts):
    data = dict(METADATA, concerts=concerts)
    path = tmp_path / "data.json"
    path.write_text(json.dumps(data), encoding="utf-8")
    return path


RECORD = {
    "date": "2027-01-15",
    "time": "21:00",
    "city": "Barcelona",
    "venue": "Sala Apolo",
    "ticket_url": "https://entradas.example/apolo",
    "source": "https://example.org/agenda",
    "checked_on": "2026-12-02",
}


# --- Price ---

PRICE = {"min": 18, "max": 25, "currency": "EUR", "fees_included": False, "door_min": 22,
         "source": "https://entradas.example/apolo", "checked_on": "2026-12-03"}


def load_price(tmp_path, price):
    _, concerts = load_concerts(write_json(tmp_path, [dict(RECORD, price=price)]))
    return concerts[0].price


def test_price_full(tmp_path):
    assert load_price(tmp_path, PRICE) == Price(
        min=18, max=25, currency="EUR", fees_included=False, door_min=22,
        source="https://entradas.example/apolo", checked_on=dt.date(2026, 12, 3))


def test_price_only_min_and_single_price(tmp_path):
    base = {"min": 18.5, "source": "https://entradas.example/x", "checked_on": "2026-12-03"}
    only_min = load_price(tmp_path, base)
    assert (only_min.min, only_min.max, only_min.currency) == (18.5, None, "EUR")
    assert only_min.fees_included is None and only_min.door_min is None
    assert load_price(tmp_path, dict(base, max=18.5)).max == 18.5


@pytest.mark.parametrize("record", [RECORD, dict(RECORD, price=None), dict(RECORD, price="")])
def test_price_missing_null_or_empty_is_none(tmp_path, record):
    _, concerts = load_concerts(write_json(tmp_path, [record]))
    assert concerts[0].price is None


@pytest.mark.parametrize("price", [
    "18 EUR", [18], 18,
    dict(PRICE, min="18"), dict(PRICE, min=True), dict(PRICE, min=-1), dict(PRICE, min=float("nan")),
    dict(PRICE, max="25"), dict(PRICE, max=False), dict(PRICE, max=10),
    dict(PRICE, door_min="22"), dict(PRICE, door_min=-5),
    dict(PRICE, currency="USD"), dict(PRICE, currency=None),
    dict(PRICE, fees_included="yes"), dict(PRICE, fees_included=1),
    dict(PRICE, source="http://entradas.example/x"), dict(PRICE, source=None),
    dict(PRICE, checked_on="03/12/2026"), dict(PRICE, checked_on="2026-02-30"),
])
def test_price_invalid(tmp_path, price):
    with pytest.raises(ValueError, match="Concert 1: 'price"):
        load_price(tmp_path, price)


@pytest.mark.parametrize("field", ["min", "source", "checked_on"])
def test_price_missing_required_key(tmp_path, field):
    price = {k: v for k, v in PRICE.items() if k != field}
    with pytest.raises(ValueError, match="Concert 1: 'price"):
        load_price(tmp_path, price)


# --- Status ---

@pytest.mark.parametrize("value", ["sold_out", "cancelled", "postponed", "free"])
def test_status_valid_values(tmp_path, value):
    _, concerts = load_concerts(write_json(tmp_path, [dict(RECORD, status=value)]))
    assert concerts[0].status == value


@pytest.mark.parametrize("record", [RECORD, dict(RECORD, status=None), dict(RECORD, status="")])
def test_status_missing_null_or_empty_is_none(tmp_path, record):
    _, concerts = load_concerts(write_json(tmp_path, [record]))
    assert concerts[0].status is None


@pytest.mark.parametrize("value", ["agotado", "SOLD_OUT", 3, ["free"]])
def test_status_invalid_value(tmp_path, value):
    with pytest.raises(ValueError, match="Concert 1: 'status' must be one of"):
        load_concerts(write_json(tmp_path, [dict(RECORD, status=value)]))


def test_load_sample_json(tmp_path):
    metadata, concerts = load_concerts(write_json(tmp_path, [RECORD]))
    assert metadata["artist"] == "Itaca Band"
    assert "concerts" not in metadata
    assert concerts == [
        Concert(
            date=dt.date(2027, 1, 15),
            city="Barcelona",
            venue="Sala Apolo",
            ticket_url="https://entradas.example/apolo",
            source="https://example.org/agenda",
            checked_on=dt.date(2026, 12, 2),
            time="21:00",
        )
    ]


def test_load_optional_fields_missing(tmp_path):
    record = {k: v for k, v in RECORD.items() if k not in ("time", "ticket_url")}
    _, concerts = load_concerts(write_json(tmp_path, [record]))
    assert concerts[0].time is None
    assert concerts[0].ticket_url is None


@pytest.mark.parametrize("field", ["date", "venue", "city", "source", "checked_on"])
def test_load_missing_required_field(tmp_path, field):
    record = {k: v for k, v in RECORD.items() if k != field}
    with pytest.raises(ValueError, match=f"Concert 1: missing required field '{field}'"):
        load_concerts(write_json(tmp_path, [record]))


@pytest.mark.parametrize("value", ["15/01/2027", "2027-13-01", "tomorrow"])
def test_load_non_iso_date(tmp_path, value):
    with pytest.raises(ValueError, match="date"):
        load_concerts(write_json(tmp_path, [dict(RECORD, date=value)]))


def test_load_invalid_time(tmp_path):
    with pytest.raises(ValueError, match="time"):
        load_concerts(write_json(tmp_path, [dict(RECORD, time="9pm")]))


def test_load_without_concert_list(tmp_path):
    path = tmp_path / "data.json"
    path.write_text(json.dumps(METADATA), encoding="utf-8")
    with pytest.raises(ValueError, match="concerts"):
        load_concerts(path)


# --- Real data ---

def test_there_is_real_data():
    assert DATA_FILES, "data/ must have at least one concerts JSON"


@pytest.mark.parametrize("path", DATA_FILES, ids=lambda p: p.name)
def test_real_data_loads(path):
    # The list may be empty if no dates are announced, but the file must be valid.
    metadata, concerts = load_concerts(path)
    assert metadata.get("sources")
    assert metadata.get("updated_on")
    for c in concerts:
        assert c.source
        assert isinstance(c.checked_on, dt.date)


@pytest.mark.parametrize("path", DATA_FILES, ids=lambda p: p.name)
def test_real_data_uses_english_keys(path):
    # Guards against Spanish (or any other) keys sneaking into the data
    data = json.loads(path.read_text(encoding="utf-8"))
    assert set(data) == ROOT_KEYS
    for i, concert in enumerate(data["concerts"], start=1):
        extra = set(concert) - CONCERT_KEYS
        assert not extra, f"concert {i}: unsupported keys {sorted(extra)}"


def test_data_files_have_english_names():
    for path in DATA_FILES:
        assert path.name.startswith("concerts-"), path.name


# --- Structure validation ---

def write_raw(tmp_path, data):
    path = tmp_path / "raw.json"
    path.write_text(json.dumps(data), encoding="utf-8")
    return path


@pytest.mark.parametrize("data", [[], "text", 3, None])
def test_load_top_level_not_object(tmp_path, data):
    with pytest.raises(ValueError, match="object"):
        load_concerts(write_raw(tmp_path, data))


@pytest.mark.parametrize("item", ["text", 3, None, ["2027-01-15"]])
def test_load_concert_not_object(tmp_path, item):
    with pytest.raises(ValueError, match="Concert 1"):
        load_concerts(write_json(tmp_path, [item]))


@pytest.mark.parametrize("sources", ["https://example.org", [1, 2], ["https://a.org", None], {"a": 1}])
def test_load_sources_not_list_of_strings(tmp_path, sources):
    data = dict(METADATA, sources=sources, concerts=[RECORD])
    with pytest.raises(ValueError, match="sources"):
        load_concerts(write_raw(tmp_path, data))


def test_load_impossible_date(tmp_path):
    with pytest.raises(ValueError, match="date"):
        load_concerts(write_json(tmp_path, [dict(RECORD, date="2027-02-30")]))


# --- https URLs required ---

@pytest.mark.parametrize("url", ["http://entradas.example/x", "javascript:alert(1)", "ftp://x.org", 3])
def test_load_ticket_url_not_https(tmp_path, url):
    with pytest.raises(ValueError, match="ticket_url"):
        load_concerts(write_json(tmp_path, [dict(RECORD, ticket_url=url)]))


@pytest.mark.parametrize("url", [None, ""])
def test_load_empty_ticket_url_is_none(tmp_path, url):
    _, concerts = load_concerts(write_json(tmp_path, [dict(RECORD, ticket_url=url)]))
    assert concerts[0].ticket_url is None


@pytest.mark.parametrize("url", ["http://example.org/agenda", "javascript:alert(1)", 3])
def test_load_source_not_https(tmp_path, url):
    with pytest.raises(ValueError, match="source"):
        load_concerts(write_json(tmp_path, [dict(RECORD, source=url)]))


@pytest.mark.parametrize("sources", [["http://insecure.org"], ["https://a.org", "javascript:alert(1)"]])
def test_load_global_sources_not_https(tmp_path, sources):
    data = dict(METADATA, sources=sources, concerts=[RECORD])
    with pytest.raises(ValueError, match="sources"):
        load_concerts(write_raw(tmp_path, data))


@pytest.mark.parametrize("field,value", [("city", 3), ("venue", ["Sala"])])
def test_load_text_not_string(tmp_path, field, value):
    with pytest.raises(ValueError, match=field):
        load_concerts(write_json(tmp_path, [dict(RECORD, **{field: value})]))


# --- Doors time ---

def test_load_valid_doors(tmp_path):
    _, concerts = load_concerts(write_json(tmp_path, [dict(RECORD, doors="20:00")]))
    assert concerts[0].doors == "20:00"


@pytest.mark.parametrize("extra", [{}, {"doors": None}, {"doors": ""}])
def test_load_missing_or_null_doors_is_none(tmp_path, extra):
    _, concerts = load_concerts(write_json(tmp_path, [dict(RECORD, **extra)]))
    assert concerts[0].doors is None


@pytest.mark.parametrize("value", ["8pm", "25:00", 20])
def test_load_invalid_doors(tmp_path, value):
    with pytest.raises(ValueError, match="doors"):
        load_concerts(write_json(tmp_path, [dict(RECORD, doors=value)]))


def test_doors_without_time_is_valid(tmp_path):
    _, concerts = load_concerts(write_json(tmp_path, [dict(RECORD, doors="20:00", time=None)]))
    assert (concerts[0].doors, concerts[0].time) == ("20:00", None)


def test_real_data_times_have_format():
    for path in DATA_FILES:
        for c in json.loads(path.read_text(encoding="utf-8"))["concerts"]:
            for field in ("time", "doors"):
                if c.get(field):
                    assert re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", c[field]), (c["date"], field)


def test_real_data_doors_not_after_start():
    # Only checked here; the validator does not require it (see data/README.md).
    for path in DATA_FILES:
        for c in json.loads(path.read_text(encoding="utf-8"))["concerts"]:
            if c.get("doors") and c.get("time"):
                assert c["doors"] <= c["time"], c["date"]
