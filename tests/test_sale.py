"""Datos de venta (`sale`) y `announced_on` por concierto (BOLO-144)."""
import copy
import datetime as dt
import json

import pytest

from src.concerts import Concert, check_ticket_notes, load_concerts

RECORD = {
    "date": "2027-03-20", "time": "21:00", "city": "Madrid", "venue": "Sala Uno",
    "ticket_url": "https://t.example/e", "source": "https://example.org/a", "checked_on": "2026-12-01",
}
PRESALE = {
    "name": "Preventa fan club", "kind": "fan_club",
    "registration_url": "https://t.example/registro", "registration_ends_at": "2026-12-09T12:00",
    "starts_at": "2026-12-10T10:00", "ends_at": "2026-12-11T10:00", "code_required": True,
    "limit_per_person": 4, "url": "https://t.example/preventa",
}
SALE = {
    "on_sale_at": "2026-12-12T10:00", "limit_per_person": 6, "price_may_vary": False,
    "presales": [PRESALE],
    "channels": [{"kind": "ticketer", "name": "Ticketera", "url": "https://t.example/e", "note": "Gastos aparte"},
                 {"kind": "box_office", "name": "Taquilla", "url": None}],
    "resale": {"name": "Reventa oficial", "url": "https://t.example/reventa"},
    "source": "https://example.org/venta", "checked_on": "2026-12-02",
}


def load(tmp_path, **extra):
    record = copy.deepcopy(RECORD)
    record.update(copy.deepcopy(extra))
    path = tmp_path / "d.json"
    path.write_text(json.dumps({"concerts": [record]}), encoding="utf-8")
    return load_concerts(path)[1][0]


def with_sale(tmp_path, **changes):
    sale = copy.deepcopy(SALE)
    sale.update(copy.deepcopy(changes))
    return load(tmp_path, sale=sale)


def test_sale_absent_is_none_and_announced_on(tmp_path):
    c = load(tmp_path)
    assert c.sale is None and c.announced_on is None
    c = load(tmp_path, sale=None, announced_on="2026-11-30")
    assert c.sale is None and c.announced_on == dt.date(2026, 11, 30)


def test_sale_full_is_valid(tmp_path):
    s = with_sale(tmp_path).sale
    assert s.on_sale_at == "2026-12-12T10:00" and s.limit_per_person == 6 and s.price_may_vary is False
    assert s.presales[0].name == "Preventa fan club" and s.presales[0].registration_ends_at == "2026-12-09T12:00"
    assert s.channels[1].url is None and s.channels[0].note == "Gastos aparte"
    assert s.resale.url == "https://t.example/reventa" and s.checked_on == dt.date(2026, 12, 2)


def test_sale_minimal_with_nulls(tmp_path):
    s = load(tmp_path, sale={"on_sale_at": None, "source": "https://x.example/v", "checked_on": "2026-12-02"}).sale
    assert s.on_sale_at is None and s.presales == () and s.channels == () and s.resale is None


@pytest.mark.parametrize("bad", ["2026-12-12", "2026-12-12 10:00", "2026-13-12T10:00", "2026-12-12T25:00", 5])
def test_on_sale_at_invalid(tmp_path, bad):
    with pytest.raises(ValueError, match="on_sale_at"):
        with_sale(tmp_path, on_sale_at=bad)


@pytest.mark.parametrize("bad", [0, 21, 1.5, True, "3"])
def test_limit_per_person_invalid(tmp_path, bad):
    with pytest.raises(ValueError, match="limit_per_person"):
        with_sale(tmp_path, limit_per_person=bad)


def test_price_may_vary_must_be_bool(tmp_path):
    with pytest.raises(ValueError, match="price_may_vary"):
        with_sale(tmp_path, price_may_vary="si")


def test_sale_requires_source_and_checked_on(tmp_path):
    for key in ("source", "checked_on"):
        sale = {k: v for k, v in SALE.items() if k != key}
        with pytest.raises(ValueError, match=key):
            load(tmp_path, sale=sale)
    with pytest.raises(ValueError, match="source"):
        with_sale(tmp_path, source="http://x.example")


def test_general_sale_must_be_before_concert(tmp_path):
    with pytest.raises(ValueError, match="before the concert"):
        with_sale(tmp_path, on_sale_at="2027-03-20T22:00")
    with_sale(tmp_path, on_sale_at="2027-03-20T20:59")


def test_presale_limits(tmp_path):
    with pytest.raises(ValueError, match="presales"):
        with_sale(tmp_path, presales=[PRESALE] * 7)


@pytest.mark.parametrize("key,value,match", [
    ("kind", "otro", "kind"),
    ("name", "<b>x</b>", "name"),
    ("url", "http://t.example/p", "url"),
    ("url", "https://t.example/p?utm_source=x", "url"),
    ("limit_per_person", 0, "limit_per_person"),
    ("code_required", "si", "code_required"),
    ("starts_at", "tomorrow", "starts_at"),
    ("ends_at", "2026-12-10T10:00", "ends_at"),  # igual que starts_at: debe ser posterior
    ("ends_at", "2026-12-09T10:00", "ends_at"),
    ("starts_at", "2027-03-21T10:00", "before the concert"),
])
def test_presale_invalid(tmp_path, key, value, match):
    with pytest.raises(ValueError, match=match):
        with_sale(tmp_path, presales=[dict(PRESALE, **{key: value})])


def test_presale_registration_rules(tmp_path):
    no_ends = {k: v for k, v in PRESALE.items() if k != "registration_ends_at"}
    with pytest.raises(ValueError, match="registration"):
        with_sale(tmp_path, presales=[no_ends])
    no_url = {k: v for k, v in PRESALE.items() if k != "registration_url"}
    with pytest.raises(ValueError, match="registration"):
        with_sale(tmp_path, presales=[no_url])
    with pytest.raises(ValueError, match="registration_ends_at"):  # no termina antes de starts_at
        with_sale(tmp_path, presales=[dict(PRESALE, registration_ends_at="2026-12-10T10:00")])
    with pytest.raises(ValueError, match="registration_url"):
        with_sale(tmp_path, presales=[dict(PRESALE, registration_url="http://x.example")])
    both_absent = {k: v for k, v in PRESALE.items() if not k.startswith("registration")}
    assert with_sale(tmp_path, presales=[both_absent]).sale.presales[0].registration_url is None


@pytest.mark.parametrize("channel", [
    {"kind": "otro", "name": "x", "url": None},
    {"kind": "ticketer", "name": "", "url": None},
    {"kind": "ticketer", "name": "x"},  # url obligatoria (puede ser null)
    {"kind": "ticketer", "name": "x", "url": "http://x.example"},
    {"kind": "ticketer", "name": "x", "url": None, "note": "<b>"},
    {"kind": "ticketer", "name": "x", "url": None, "note": "a" * 101},
])
def test_channel_invalid(tmp_path, channel):
    with pytest.raises(ValueError, match="channel"):
        with_sale(tmp_path, channels=[channel])


def test_channels_max_six(tmp_path):
    with pytest.raises(ValueError, match="channels"):
        with_sale(tmp_path, channels=[{"kind": "other", "name": "x", "url": None}] * 7)


@pytest.mark.parametrize("resale", [{"name": "x"}, {"name": "x", "url": "http://x.example"}, {"url": "https://x.example"}, "x"])
def test_resale_invalid(tmp_path, resale):
    with pytest.raises(ValueError, match="resale"):
        with_sale(tmp_path, resale=resale)


def test_affiliate_and_utm_urls_rejected(tmp_path):
    with pytest.raises(ValueError, match="channel"):
        with_sale(tmp_path, channels=[{"kind": "ticketer", "name": "x", "url": "https://t.example/e?utm_medium=a"}])
    with pytest.raises(ValueError, match="resale"):
        with_sale(tmp_path, resale={"name": "x", "url": "https://t.example/r?utm_campaign=a"})


def test_announced_on_invalid(tmp_path):
    with pytest.raises(ValueError, match="announced_on"):
        load(tmp_path, announced_on="ayer")


# --- Coherencia con ticket_note (depende del dia: check_ticket_notes) ---

def _concert(**kw):
    base = dict(date=dt.date(2027, 3, 20), city="X", venue="V", ticket_url=None, source="https://s.org",
                checked_on=dt.date(2026, 12, 1))
    return Concert(**{**base, **kw})


def test_future_sale_without_ticket_url_needs_not_on_sale_yet(tmp_path):
    sale = with_sale(tmp_path).sale  # on_sale_at 2026-12-12
    today = dt.date(2026, 12, 4)
    check_ticket_notes([("b", _concert(sale=sale, ticket_note="not_on_sale_yet"))], today)
    with pytest.raises(ValueError, match="not_on_sale_yet"):
        check_ticket_notes([("b", _concert(sale=sale, ticket_note="no_official_seller"))], today)
    # una vez pasada la fecha de venta ya no se exige
    check_ticket_notes([("b", _concert(sale=sale, ticket_note="no_official_seller"))], dt.date(2026, 12, 13))
    # con ticket_url no se exige nada
    check_ticket_notes([("b", _concert(sale=sale, ticket_url="https://t.example/e"))], today)
