"""Tests for the model and validation of the concert data (data/*.json)."""
import datetime as dt
import json
import re
from pathlib import Path

import pytest

from src.concerts import TICKET_NOTES, check_ticket_notes, Concert, Price, TicketCheck, concert_source_hosts, load_band, load_bands, load_concerts, load_styles

ROOT = Path(__file__).resolve().parent.parent
DATA_FILES = sorted((ROOT / "data" / "bands").glob("*.json"))
STYLES_FILE = ROOT / "data" / "styles.json"

METADATA = {
    "slug": "itaca-band",
    "name": "Itaca Band",
    "styles": {"primary": "reggae", "secondary": ["ska"]},
    "updated_on": "2026-12-02",
    "sources": ["https://example.org/agenda"],
}

ROOT_KEYS = {"slug", "name", "styles", "updated_on", "sources", "concerts"}
OPTIONAL_ROOT_KEYS = {"website", "social", "description"}
CONCERT_KEYS = {"date", "time", "doors", "city", "venue", "ticket_url", "source", "checked_on", "status", "price", "confirmed_by", "ticket_check", "notes", "area", "date_end", "date_confirmed", "ticket_note", "previous_venue", "history", "festival"}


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

@pytest.mark.parametrize("value", ["confirmed", "sold_out", "cancelled", "postponed", "venue_changed", "free"])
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
    assert metadata["name"] == "Itaca Band"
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


# --- Notes ---

def load_notes(tmp_path, record_extra):
    _, concerts = load_concerts(write_json(tmp_path, [dict(RECORD, **record_extra)]))
    return concerts[0].notes


def test_notes_valid_and_stripped(tmp_path):
    assert load_notes(tmp_path, {"notes": "  Fecha reprogramada  "}) == "Fecha reprogramada"


def test_notes_absent_or_null_is_none(tmp_path):
    assert load_notes(tmp_path, {}) is None
    assert load_notes(tmp_path, {"notes": None}) is None


def test_notes_200_chars_is_valid(tmp_path):
    assert load_notes(tmp_path, {"notes": "a" * 200}) == "a" * 200


@pytest.mark.parametrize("value", ["", "   ", 5, ["x"], "a" * 201, "<b>hola</b>", "a > b"])
def test_notes_invalid(tmp_path, value):
    with pytest.raises(ValueError, match="Concert 1: 'notes'"):
        load_notes(tmp_path, {"notes": value})


# --- ticket_note (BOLO-102) ---

def load_ticket_note(tmp_path, **extra):
    _, concerts = load_concerts(write_json(tmp_path, [dict(RECORD, **extra)]))
    return concerts[0]


@pytest.mark.parametrize("value", TICKET_NOTES)
def test_ticket_note_valid_values_without_url(tmp_path, value):
    assert load_ticket_note(tmp_path, ticket_url=None, ticket_note=value).ticket_note == value


def test_ticket_note_absent_or_null_is_none(tmp_path):
    assert load_ticket_note(tmp_path).ticket_note is None
    assert load_ticket_note(tmp_path, ticket_url=None, ticket_note=None).ticket_note is None


@pytest.mark.parametrize("value", ["", "other", 5, ["free"], "FREE"])
def test_ticket_note_invalid_value(tmp_path, value):
    with pytest.raises(ValueError, match="Concert 1: 'ticket_note'"):
        load_ticket_note(tmp_path, ticket_url=None, ticket_note=value)


def test_ticket_note_with_ticket_url_is_incoherent(tmp_path):
    with pytest.raises(ValueError, match="Concert 1: 'ticket_note'"):
        load_ticket_note(tmp_path, ticket_note="free")


def _concert(**kw):
    base = dict(date=dt.date(2027, 1, 15), city="X", venue="V", ticket_url=None, source="https://s.org",
                checked_on=dt.date(2026, 12, 1))
    return Concert(**{**base, **kw})


TODAY = dt.date(2026, 12, 4)


def test_check_ticket_notes_future_without_url_or_note_fails():
    with pytest.raises(ValueError, match="2027-01-15"):
        check_ticket_notes([("band", _concert())], TODAY)


def test_check_ticket_notes_ok_cases():
    check_ticket_notes([
        ("a", _concert(ticket_note="free")),
        ("b", _concert(ticket_url="https://t.example/e")),
        ("c", _concert(date=dt.date(2026, 12, 3))),  # past, no note needed
    ], TODAY)


def test_check_ticket_notes_uses_date_end_for_future():
    festival = _concert(date=dt.date(2026, 12, 1), date_end=dt.date(2026, 12, 5))
    with pytest.raises(ValueError):
        check_ticket_notes([("f", festival)], TODAY)


# --- Area (BOLO-58) ---

def load_area(tmp_path, record_extra):
    _, concerts = load_concerts(write_json(tmp_path, [dict(RECORD, **record_extra)]))
    return concerts[0].area


def test_area_valid_stripped_and_optional(tmp_path):
    assert load_area(tmp_path, {"area": "  Barcelona "}) == "Barcelona"
    assert load_area(tmp_path, {}) is None
    assert load_area(tmp_path, {"area": None}) is None


@pytest.mark.parametrize("value", ["", "  ", 5, ["x"], "a" * 101, "<b>x</b>", "Barcelona (BCN)"])
def test_area_invalid(tmp_path, value):
    with pytest.raises(ValueError, match="Concert 1: 'area'"):
        load_area(tmp_path, {"area": value})


def test_real_data_groups_metropolitan_areas():
    from src.concerts import DATA_DIR
    areas = {}
    for f in (DATA_DIR / "bands").glob("*.json"):
        _, cs = load_concerts(f)
        for c in cs:
            areas[c.city] = c.area
    assert areas["L'Hospitalet de Llobregat (Barcelona)"] == "Barcelona"
    assert areas["Mislata (Valencia)"] == "Valencia"
    assert areas["La Zubia (Granada)"] == "Granada"
    assert areas["Villarrobledo (Albacete)"] == "Albacete"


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
    assert ROOT_KEYS <= set(data) <= ROOT_KEYS | OPTIONAL_ROOT_KEYS
    for i, concert in enumerate(data["concerts"], start=1):
        extra = set(concert) - CONCERT_KEYS
        assert not extra, f"concert {i}: unsupported keys {sorted(extra)}"


def test_data_files_are_named_after_slug():
    for path in DATA_FILES:
        assert json.loads(path.read_text(encoding="utf-8"))["slug"] == path.stem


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


# --- Styles catalog ---

def styles_file(tmp_path, styles, name="styles.json"):
    path = tmp_path / name
    path.write_text(json.dumps({"updated_on": "2026-12-03", "styles": styles}), encoding="utf-8")
    return path


def style(slug, parent=None, **extra):
    record = {"slug": slug, "name": {"es": slug.title(), "en": slug.title()}, **extra}
    if parent:
        record["parent"] = parent
    return record


def test_real_styles_load():
    styles = load_styles(STYLES_FILE)
    assert {"reggae", "ska", "cumbia", "rock", "punk"} <= set(styles)
    assert styles["punk"]["parent"] == "rock"


def test_styles_valid_with_parent(tmp_path):
    styles = load_styles(styles_file(tmp_path, [style("rock"), style("punk", "rock")]))
    assert set(styles) == {"rock", "punk"}


@pytest.mark.parametrize("bad", [
    [style("Rock")], [style("hip_hop")], [style("-x")], [style("rock"), style("rock")],
    [style("a", "zzz")], [style("a", "a")], [style("a", "b"), style("b", "a")],
    [style("a", "b"), style("b", "c"), style("c", "a")],
    [{"slug": "a", "name": {"es": "A"}}], [{"slug": "a", "name": {"es": "A", "en": ""}}],
    [{"slug": "a", "name": "A"}], ["a"],
])
def test_styles_invalid(tmp_path, bad):
    with pytest.raises(ValueError):
        load_styles(styles_file(tmp_path, bad))


def test_styles_without_list(tmp_path):
    path = tmp_path / "styles.json"
    path.write_text("{}", encoding="utf-8")
    with pytest.raises(ValueError, match="styles"):
        load_styles(path)


# --- Band root validation ---

CATALOG = {s: {} for s in ("reggae", "ska", "cumbia", "rock")}


def band_file(tmp_path, filename="itaca-band.json", **changes):
    data = dict(METADATA, concerts=[RECORD])
    data.update(changes)
    data = {k: v for k, v in data.items() if v is not ...}
    path = tmp_path / filename
    path.write_text(json.dumps(data), encoding="utf-8")
    return path


def test_band_valid_returns_metadata_and_concerts(tmp_path):
    metadata, concerts = load_band(band_file(tmp_path), CATALOG)
    assert metadata["slug"] == "itaca-band" and "concerts" not in metadata
    assert len(concerts) == 1


def test_band_valid_with_optional_fields(tmp_path):
    path = band_file(tmp_path, website="https://itacaband.com", description="Reggae band",
                     social={"instagram": "https://instagram.com/itaca"})
    metadata, _ = load_band(path, CATALOG)
    assert metadata["social"]["instagram"].startswith("https://")


def test_band_reads_default_catalog(tmp_path):
    load_band(band_file(tmp_path))


@pytest.mark.parametrize("slug", ["Itaca", "itaca_band", "itaca--band", "-itaca", "itaca-", "", 3])
def test_band_malformed_slug(tmp_path, slug):
    with pytest.raises(ValueError, match="slug"):
        load_band(band_file(tmp_path, slug=slug), CATALOG)


def test_band_slug_must_match_filename(tmp_path):
    with pytest.raises(ValueError, match="slug"):
        load_band(band_file(tmp_path, filename="otra-banda.json"), CATALOG)


@pytest.mark.parametrize("name", ["", "  ", 3, None])
def test_band_invalid_name(tmp_path, name):
    with pytest.raises(ValueError, match="name"):
        load_band(band_file(tmp_path, name=name), CATALOG)


@pytest.mark.parametrize("styles", [
    {"primary": "jazz", "secondary": []},
    {"primary": "reggae", "secondary": ["jazz"]},
    {"primary": "reggae", "secondary": ["ska", "ska"]},
    {"primary": "reggae", "secondary": ["reggae"]},
    {"primary": "reggae", "secondary": "ska"},
    {"secondary": []},
    "reggae",
    ...,
])
def test_band_invalid_styles(tmp_path, styles):
    with pytest.raises(ValueError, match="styles"):
        load_band(band_file(tmp_path, styles=styles), CATALOG)


def test_band_secondary_optional(tmp_path):
    load_band(band_file(tmp_path, styles={"primary": "reggae"}), CATALOG)


@pytest.mark.parametrize("field,value", [
    ("website", "http://itacaband.com"), ("website", 3),
    ("social", {"instagram": "http://x.com/a"}), ("social", ["https://x.com"]), ("social", {"": "https://x.com"}),
    ("description", 3), ("description", ""),
    ("updated_on", "03/12/2026"),
])
def test_band_invalid_optional_fields(tmp_path, field, value):
    with pytest.raises(ValueError, match=field):
        load_band(band_file(tmp_path, **{field: value}), CATALOG)


def test_band_sources_still_validated(tmp_path):
    with pytest.raises(ValueError, match="sources"):
        load_band(band_file(tmp_path, sources=["http://x.org"]), CATALOG)


@pytest.mark.parametrize("path", DATA_FILES, ids=lambda p: p.name)
def test_real_bands_load_with_real_styles(path):
    load_band(path, load_styles(STYLES_FILE))


# --- Itaca Band migration ---

def test_itaca_band_migrated():
    metadata, concerts = load_band(ROOT / "data" / "bands" / "itaca-band.json", load_styles(STYLES_FILE))
    assert (metadata["slug"], metadata["name"]) == ("itaca-band", "Itaca Band")
    assert "artist" not in metadata
    assert metadata["styles"] == {"primary": "reggae", "secondary": ["ska", "cumbia"]}
    assert [c.date.isoformat() for c in concerts] == [
        "2027-01-16", "2027-02-05", "2027-02-06", "2027-03-06", "2027-03-13", "2027-04-09",
        "2027-04-17", "2027-04-29", "2027-11-05", "2027-12-10"]


# --- Whole data/bands directory ---

def test_load_bands_real_directory():
    bands = load_bands()
    assert "itaca-band" in bands
    assert set(bands) == {p.stem for p in DATA_FILES}


def test_load_bands_fails_on_unknown_style(tmp_path):
    band_file(tmp_path, styles={"primary": "polka"})
    with pytest.raises(ValueError, match="catalog"):
        load_bands(tmp_path, CATALOG)


def test_load_bands_fails_on_duplicated_slug(tmp_path, monkeypatch):
    import src.concerts as mod
    band_file(tmp_path, filename="a.json", slug="a")
    band_file(tmp_path, filename="b.json", slug="b")
    real = mod.load_band
    monkeypatch.setattr(mod, "load_band", lambda p, s=None: (lambda m, c: (dict(m, slug="a"), c))(*real(p, s)))
    with pytest.raises(ValueError, match="duplicated slug"):
        load_bands(tmp_path, CATALOG)


def test_load_bands_fails_on_slug_not_matching_filename(tmp_path):
    band_file(tmp_path, filename="otra.json")
    with pytest.raises(ValueError, match="file name"):
        load_bands(tmp_path, CATALOG)


def test_load_bands_fails_when_primary_in_secondary(tmp_path):
    band_file(tmp_path, styles={"primary": "ska", "secondary": ["ska"]})
    with pytest.raises(ValueError, match="primary"):
        load_bands(tmp_path, CATALOG)


# --- confirmed_by and independent sources (BOLO-32) ---

def load_one(tmp_path, **changes):
    _, concerts = load_concerts(write_json(tmp_path, [dict(RECORD, **changes)]))
    return concerts[0]


def test_confirmed_by_valid(tmp_path):
    concert = load_one(tmp_path, confirmed_by=["https://www.songkick.com/x", "https://wegow.com/y"])
    assert concert.confirmed_by == ("https://www.songkick.com/x", "https://wegow.com/y")


def test_confirmed_by_defaults_to_empty(tmp_path):
    assert load_one(tmp_path).confirmed_by == ()
    assert load_one(tmp_path, confirmed_by=None).confirmed_by == ()


@pytest.mark.parametrize("value", [
    "https://x.example/a", {"a": 1}, 3, ["http://x.example/a"], [3], ["https://x.example/a", "https://x.example/a"],
])
def test_confirmed_by_invalid(tmp_path, value):
    with pytest.raises(ValueError, match="confirmed_by"):
        load_one(tmp_path, confirmed_by=value)


def hosts(tmp_path, **changes):
    return concert_source_hosts(load_one(tmp_path, **changes))


def test_source_hosts_two_different_hosts(tmp_path):
    assert len(hosts(tmp_path)) == 2  # source example.org + ticket_url entradas.example


def test_source_hosts_same_host_counts_once(tmp_path):
    result = hosts(tmp_path, ticket_url="https://EXAMPLE.org/otra-pagina")
    assert result == {"example.org"}


def test_source_hosts_null_ticket_plus_confirmed_by(tmp_path):
    assert len(hosts(tmp_path, ticket_url=None)) == 1
    assert len(hosts(tmp_path, ticket_url=None, confirmed_by=["https://songkick.com/z"])) == 2


# Concerts allowed with a single host (legacy data); empty: every real concert has 2 hosts
SINGLE_SOURCE_LEGACY = set()


def all_real_concerts():
    styles = load_styles(STYLES_FILE)
    return {slug: pair for slug, pair in load_bands(ROOT / "data" / "bands", styles).items()}


def test_every_real_concert_has_two_source_hosts():
    seen, failures = set(), []
    for slug, (_, concerts) in all_real_concerts().items():
        for concert in concerts:
            key = (slug, concert.date.isoformat())
            seen.add(key)
            if len(concert_source_hosts(concert)) < 2 and key not in SINGLE_SOURCE_LEGACY:
                failures.append(key)
    assert not failures, f"concerts with fewer than 2 distinct source hosts: {failures}"
    assert SINGLE_SOURCE_LEGACY <= seen, "SINGLE_SOURCE_LEGACY has stale entries"


def test_real_bands_are_several_and_distinct():
    bands = all_real_concerts()
    assert len(bands) >= 3
    names = [m["name"].casefold() for m, _ in bands.values()]
    assert len(set(names)) == len(names), "duplicated band names"


def test_every_real_band_has_a_future_concert():
    for slug, (metadata, concerts) in all_real_concerts().items():
        checked = dt.date.fromisoformat(metadata["updated_on"])
        assert any(c.date > checked for c in concerts), f"{slug}: no concert after {checked}"


# --- BOLO-38: enlaces de compra y precios en todos los grupos ---

def _all_band_concerts():
    for path in DATA_FILES:
        data = json.loads(path.read_text(encoding="utf-8"))
        for c in data["concerts"]:
            yield path.stem, c


def test_every_ticket_url_is_https():
    for slug, c in _all_band_concerts():
        if c.get("ticket_url") is not None:
            assert c["ticket_url"].startswith("https://"), (slug, c["date"])


def test_future_concerts_with_price_have_ticket_url():
    today = dt.date.today().isoformat()
    for slug, c in _all_band_concerts():
        if c["date"] >= today and c.get("price") is not None:
            assert c.get("ticket_url"), (slug, c["date"])


@pytest.mark.parametrize("slug", ["lagwagon", "talco"])
def test_band_has_ticket_url_in_every_concert(slug):
    data = json.loads((ROOT / "data" / "bands" / f"{slug}.json").read_text(encoding="utf-8"))
    assert data["concerts"]
    for c in data["concerts"]:
        assert c.get("ticket_url"), (slug, c["date"])


def test_lagwagon_madrid_sold_out():
    """BOLO-81: the ticket seller shows Sala LAB (Madrid, 2027-02-20) as sold out."""
    import json
    from pathlib import Path
    data = json.loads((Path(__file__).resolve().parent.parent / "data/bands/lagwagon.json").read_text())
    madrid = [c for c in data["concerts"] if c["city"] == "Madrid" and c["date"] == "2027-02-20"]
    assert len(madrid) == 1 and madrid[0]["status"] == "sold_out"


# --- ticket_check ---

TICKET_CHECK = {"state": "ok", "checked_on": "2026-12-04", "source": "https://entradas.example/apolo"}


def load_ticket_check(tmp_path, value):
    _, concerts = load_concerts(write_json(tmp_path, [dict(RECORD, ticket_check=value)]))
    return concerts[0].ticket_check


def test_ticket_check_valid(tmp_path):
    assert load_ticket_check(tmp_path, TICKET_CHECK) == TicketCheck(
        state="ok", checked_on=dt.date(2026, 12, 4), source="https://entradas.example/apolo")


@pytest.mark.parametrize("value", [None, ""])
def test_ticket_check_null_or_empty_is_none(tmp_path, value):
    assert load_ticket_check(tmp_path, value) is None


def test_ticket_check_missing_is_none(tmp_path):
    _, concerts = load_concerts(write_json(tmp_path, [RECORD]))
    assert concerts[0].ticket_check is None


@pytest.mark.parametrize("value", [
    "ok",
    dict(TICKET_CHECK, state="unknown"),
    dict(TICKET_CHECK, state=None),
    dict(TICKET_CHECK, checked_on="04/12/2026"),
    dict(TICKET_CHECK, checked_on="2026-13-40"),
    dict(TICKET_CHECK, source="http://entradas.example/apolo"),
    {k: v for k, v in TICKET_CHECK.items() if k != "source"},
    {k: v for k, v in TICKET_CHECK.items() if k != "checked_on"},
])
def test_ticket_check_invalid(tmp_path, value):
    with pytest.raises(ValueError, match="Concert 1: 'ticket_check"):
        load_ticket_check(tmp_path, value)


@pytest.mark.parametrize("path", DATA_FILES, ids=lambda p: p.stem)
def test_real_data_prices_have_source_and_date_and_ticket_check_is_valid(path):
    raw = json.loads(path.read_text(encoding="utf-8"))
    for record in raw["concerts"]:
        price = record.get("price")
        if price:
            assert price.get("source") and price.get("checked_on")
        # A broken or mismatching link stays in the data (traceability) but the API/front never expose it
        check = record.get("ticket_check")
        if check:
            assert check["state"] in ("ok", "broken", "mismatch")
            assert check["source"].startswith("https://") and check["checked_on"]


# --- fees (BOLO-82) ---

def test_price_fees_optional_and_valid(tmp_path):
    assert load_price(tmp_path, PRICE).fees is None
    assert load_price(tmp_path, dict(PRICE, fees=3)).fees == 3
    assert load_price(tmp_path, dict(PRICE, fees=None)).fees is None


@pytest.mark.parametrize("fees", [-1, "tres", True])
def test_price_fees_invalid_is_rejected(tmp_path, fees):
    with pytest.raises(ValueError):
        load_price(tmp_path, dict(PRICE, fees=fees))


@pytest.mark.parametrize("venue", ["La Riviera (segunda fecha)", "Sala Apolo [sold out]", "Festival (29 abr-1 may)"])
def test_load_venue_rejects_notes_in_name(tmp_path, venue):
    with pytest.raises(ValueError, match="venue"):
        load_concerts(write_json(tmp_path, [dict(RECORD, venue=venue)]))


def test_load_venue_clean_with_notes(tmp_path):
    _, concerts = load_concerts(write_json(tmp_path, [dict(RECORD, venue="La Riviera", notes="Segunda fecha")]))
    assert concerts[0].venue == "La Riviera" and concerts[0].notes == "Segunda fecha"


# --- Date range / unconfirmed day (BOLO-55) ---

def load_one(tmp_path, **extra):
    return load_concerts(write_json(tmp_path, [dict(RECORD, **extra)]))[1][0]


def test_date_range_defaults(tmp_path):
    c = load_one(tmp_path)
    assert c.date_end is None and c.date_confirmed is True


def test_date_range_unconfirmed(tmp_path):
    c = load_one(tmp_path, date_end="2027-01-17", date_confirmed=False)
    assert c.date_end == dt.date(2027, 1, 17) and c.date_confirmed is False


@pytest.mark.parametrize("extra", [
    {"date_end": "2027-01-15"}, {"date_end": "2027-01-14"}, {"date_end": "x"}, {"date_end": "2027-02-30"},
    {"date_confirmed": "no"}, {"date_confirmed": False},
])
def test_date_range_invalid(tmp_path, extra):
    with pytest.raises(ValueError):
        load_one(tmp_path, **extra)


def test_itaca_vina_rock_is_an_unconfirmed_range():
    _, concerts = load_band(Path("data/bands/itaca-band.json"))
    festival = next(c for c in concerts if "Vi\u00f1a Rock" in c.venue)
    assert festival.date_end == dt.date(2027, 5, 1) and festival.date_confirmed is False


# --- BOLO-75: previous_venue and history ---

def test_status_error_lists_every_value(tmp_path):
    with pytest.raises(ValueError) as error:
        load_concerts(write_json(tmp_path, [dict(RECORD, status="x")]))
    for value in ("confirmed", "venue_changed", "sold_out"):
        assert value in str(error.value)


def test_previous_venue_with_venue_changed(tmp_path):
    record = dict(RECORD, status="venue_changed", previous_venue="Sala Razzmatazz 2")
    _, concerts = load_concerts(write_json(tmp_path, [record]))
    assert concerts[0].previous_venue == "Sala Razzmatazz 2"


def test_previous_venue_default_is_none(tmp_path):
    _, concerts = load_concerts(write_json(tmp_path, [RECORD]))
    assert concerts[0].previous_venue is None and concerts[0].history == ()


@pytest.mark.parametrize("record", [
    dict(RECORD, previous_venue="Otra sala"),  # without status
    dict(RECORD, status="sold_out", previous_venue="Otra sala"),
    dict(RECORD, status="venue_changed", previous_venue="Sala Apolo"),  # equal to venue
    dict(RECORD, status="venue_changed", previous_venue="Sala (vieja)"),
    dict(RECORD, status="venue_changed", previous_venue="<b>x</b>"),
    dict(RECORD, status="venue_changed", previous_venue=""),
    dict(RECORD, status="venue_changed", previous_venue="x" * 101),
    dict(RECORD, status="venue_changed", previous_venue=3),
])
def test_previous_venue_invalid(tmp_path, record):
    with pytest.raises(ValueError, match="previous_venue"):
        load_concerts(write_json(tmp_path, [record]))


ENTRY = {"on": "2026-12-01", "change": "status", "from": None, "to": "sold_out"}


def test_history_valid(tmp_path):
    entries = [ENTRY, {"on": "2026-11-01", "change": "date", "from": "2027-01-14", "to": "2027-01-15"}]
    _, concerts = load_concerts(write_json(tmp_path, [dict(RECORD, history=entries)]))
    assert [h.change for h in concerts[0].history] == ["status", "date"]
    assert concerts[0].history[0].from_value is None and concerts[0].history[0].to == "sold_out"


def test_history_accepts_ten_entries(tmp_path):
    _, concerts = load_concerts(write_json(tmp_path, [dict(RECORD, history=[ENTRY] * 10)]))
    assert len(concerts[0].history) == 10


@pytest.mark.parametrize("history", [
    [ENTRY] * 11,
    "x",
    [3],
    [dict(ENTRY, on="01/12/2026")],
    [dict(ENTRY, change="price")],
    [dict(ENTRY, to="<b>")],
    [dict(ENTRY, to="x" * 101)],
    [dict(ENTRY, to=3)],
    [{"on": "2026-12-01", "change": "status", "to": "sold_out"}],  # no 'from'
    [ENTRY, dict(ENTRY, on="2026-12-02")],  # not most recent first
])
def test_history_invalid(tmp_path, history):
    with pytest.raises(ValueError, match="history"):
        load_concerts(write_json(tmp_path, [dict(RECORD, history=history)]))


# --- BOLO-71: enlaces sociales y bio del grupo ---

def test_band_valid_social_and_bio(tmp_path):
    social = {"spotify": "https://open.spotify.com/artist/x", "youtube": "https://youtu.be/x",
              "instagram": "https://www.instagram.com/itaca", "bandcamp": "https://itaca.bandcamp.com"}
    path = band_file(tmp_path, social=social, bio={"es": "Reggae band", "en": "Reggae band."})
    metadata, _ = load_band(path, CATALOG)
    assert metadata["bio"]["en"] == "Reggae band."


def test_band_bio_in_one_language_is_valid(tmp_path):
    load_band(band_file(tmp_path, bio={"es": "Spanish only"}), CATALOG)


@pytest.mark.parametrize("social", [
    {"tiktok": "https://tiktok.com/x"},
    {"spotify": "https://example.org/x"},
    {"spotify": "https://open.spotify.com.evil.org/x"},
    {"instagram": "http://instagram.com/x"},
    {"bandcamp": "https://bandcamp.com.evil.org"},
    {"youtube": "https://notyoutube.com/x"},
])
def test_band_social_invalid(tmp_path, social):
    with pytest.raises(ValueError, match="social"):
        load_band(band_file(tmp_path, social=social), CATALOG)


@pytest.mark.parametrize("bio", [
    "texto", {}, {"fr": "hola"}, {"es": ""}, {"es": "   "}, {"es": 3},
    {"es": "x" * 201}, {"es": "a <b> c"}, {"en": "a > b"},
])
def test_band_bio_invalid(tmp_path, bio):
    with pytest.raises(ValueError, match="bio"):
        load_band(band_file(tmp_path, bio=bio), CATALOG)


def test_band_bio_exactly_200_is_valid(tmp_path):
    load_band(band_file(tmp_path, bio={"es": "x" * 200}), CATALOG)


@pytest.mark.parametrize("value", ["on_sale", "limited", "not_on_sale_yet", "sold_out", None])
def test_ticket_check_availability_valid(tmp_path, value):
    assert load_ticket_check(tmp_path, {**TICKET_CHECK, "availability": value}).availability == value


def test_ticket_check_availability_missing_is_none(tmp_path):
    assert load_ticket_check(tmp_path, TICKET_CHECK).availability is None


def test_ticket_check_availability_invalid(tmp_path):
    with pytest.raises(ValueError, match="availability"):
        load_ticket_check(tmp_path, {**TICKET_CHECK, "availability": "soon"})
