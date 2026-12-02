"""Tests del modelo y la validación de los datos de conciertos (data/*.json)."""
import datetime as dt
import json
from pathlib import Path

import pytest

from src.concerts import Concert, load_concerts

ROOT = Path(__file__).resolve().parent.parent
DATA_FILES = sorted((ROOT / "data").glob("*.json"))

METADATA = {
    "artist": "Itaca Band",
    "updated_on": "2026-12-02",
    "sources": ["https://ejemplo.org/agenda"],
}

ROOT_KEYS = {"artist", "updated_on", "sources", "concerts"}
CONCERT_KEYS = {"date", "time", "city", "venue", "ticket_url", "source", "checked_on"}


# --- Carga ---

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
    "source": "https://ejemplo.org/agenda",
    "checked_on": "2026-12-02",
}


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
            source="https://ejemplo.org/agenda",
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
    with pytest.raises(ValueError, match=field):
        load_concerts(write_json(tmp_path, [record]))


@pytest.mark.parametrize("value", ["15/01/2027", "2027-13-01", "mañana"])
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


# --- Datos reales ---

def test_there_is_real_data():
    assert DATA_FILES, "data/ debe tener al menos un JSON de conciertos"


@pytest.mark.parametrize("path", DATA_FILES, ids=lambda p: p.name)
def test_real_data_loads(path):
    # La lista puede estar vacía si no hay fechas anunciadas, pero el archivo debe ser válido.
    metadata, concerts = load_concerts(path)
    assert metadata.get("sources")
    assert metadata.get("updated_on")
    for c in concerts:
        assert c.source
        assert isinstance(c.checked_on, dt.date)


@pytest.mark.parametrize("path", DATA_FILES, ids=lambda p: p.name)
def test_real_data_uses_english_keys(path):
    # Guarda contra claves en español (o cualquier otra) que se cuelen en los datos
    data = json.loads(path.read_text(encoding="utf-8"))
    assert set(data) == ROOT_KEYS
    for i, concert in enumerate(data["concerts"], start=1):
        extra = set(concert) - CONCERT_KEYS
        assert not extra, f"concierto {i}: claves no admitidas {sorted(extra)}"


def test_data_files_have_english_names():
    for path in DATA_FILES:
        assert path.name.startswith("concerts-"), path.name


# --- Validación de estructura ---

def write_raw(tmp_path, data):
    path = tmp_path / "raw.json"
    path.write_text(json.dumps(data), encoding="utf-8")
    return path


@pytest.mark.parametrize("data", [[], "texto", 3, None])
def test_load_top_level_not_object(tmp_path, data):
    with pytest.raises(ValueError, match="objeto"):
        load_concerts(write_raw(tmp_path, data))


@pytest.mark.parametrize("item", ["texto", 3, None, ["2027-01-15"]])
def test_load_concert_not_object(tmp_path, item):
    with pytest.raises(ValueError, match="Concierto 1"):
        load_concerts(write_json(tmp_path, [item]))


@pytest.mark.parametrize("sources", ["https://ejemplo.org", [1, 2], ["https://a.org", None], {"a": 1}])
def test_load_sources_not_list_of_strings(tmp_path, sources):
    data = dict(METADATA, sources=sources, concerts=[RECORD])
    with pytest.raises(ValueError, match="sources"):
        load_concerts(write_raw(tmp_path, data))


def test_load_impossible_date(tmp_path):
    with pytest.raises(ValueError, match="date"):
        load_concerts(write_json(tmp_path, [dict(RECORD, date="2027-02-30")]))


# --- URLs https obligatorias ---

@pytest.mark.parametrize("url", ["http://entradas.example/x", "javascript:alert(1)", "ftp://x.org", 3])
def test_load_ticket_url_not_https(tmp_path, url):
    with pytest.raises(ValueError, match="ticket_url"):
        load_concerts(write_json(tmp_path, [dict(RECORD, ticket_url=url)]))


@pytest.mark.parametrize("url", [None, ""])
def test_load_empty_ticket_url_is_none(tmp_path, url):
    _, concerts = load_concerts(write_json(tmp_path, [dict(RECORD, ticket_url=url)]))
    assert concerts[0].ticket_url is None


@pytest.mark.parametrize("url", ["http://ejemplo.org/agenda", "javascript:alert(1)", 3])
def test_load_source_not_https(tmp_path, url):
    with pytest.raises(ValueError, match="source"):
        load_concerts(write_json(tmp_path, [dict(RECORD, source=url)]))


@pytest.mark.parametrize("sources", [["http://insegura.org"], ["https://a.org", "javascript:alert(1)"]])
def test_load_global_sources_not_https(tmp_path, sources):
    data = dict(METADATA, sources=sources, concerts=[RECORD])
    with pytest.raises(ValueError, match="sources"):
        load_concerts(write_raw(tmp_path, data))


@pytest.mark.parametrize("field,value", [("city", 3), ("venue", ["Sala"])])
def test_load_text_not_string(tmp_path, field, value):
    with pytest.raises(ValueError, match=field):
        load_concerts(write_json(tmp_path, [dict(RECORD, **{field: value})]))
