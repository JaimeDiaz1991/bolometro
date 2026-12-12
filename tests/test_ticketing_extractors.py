"""Contract tests of the ticketing extractors (synthetic fixtures, no network)."""
from pathlib import Path

import pytest

from src.ticketing import AVAILABILITIES, TicketInfo, detect_provider, extract

FIXTURES = Path(__file__).resolve().parent / "fixtures" / "ticketing"


def load(name):
    return (FIXTURES / f"{name}.html").read_text(encoding="utf-8")


URLS = {
    "woutick": "https://woutick.com/es/entradas/banda-sintetica-uno",
    "hfmn_crew": "https://hfmncrew.com/events/banda-sintetica-dos",
    "universe": "https://www.universe.com/events/banda-sintetica-tres",
    "ticketvip": "https://www.ticketvip.es/entradas/banda-sintetica-cuatro",
    "dice": "https://dice.fm/event/banda-sintetica-cinco",
    "taquilla": "https://www.taquilla.com/entradas/banda-sintetica-seis",
    # Manual provider (BOLO-103): only saved pages, the real site blocks automated reads
    "entradas_com": "https://www.entradas.com/event/banda-sintetica-dos-auditorio-el-greco-21343580/",
}

# provider -> expected fields of the happy-path fixture
EXPECTED = {
    "woutick": dict(date="2027-03-13", time="21:00", doors="20:00", venue="Sala Ejemplo", city="Zaragoza",
                    price_min=18.0, price_max=18.0, fees_included=True, currency="EUR", availability="on_sale"),
    "hfmn_crew": dict(date="2027-04-02", time="22:30", doors="21:30", venue="Club Muestra", city="Madrid",
                      price_min=12.0, price_max=15.0, fees_included=False, currency="EUR", availability="on_sale"),
    "universe": dict(date="2027-05-08", time="20:00", doors="19:00", venue="Teatro Ficticio", city="Valencia",
                     price_min=25.0, price_max=25.0, fees_included=None, currency="EUR",
                     availability="not_on_sale_yet"),
    "ticketvip": dict(date="2027-06-11", time="21:30", doors=None, venue="Sala Prueba", city="Sevilla",
                      price_min=10.5, price_max=10.5, fees_included=True, currency="EUR", availability="on_sale"),
    # Not EUR: no price, but the currency is reported and there is a warning
    "dice": dict(date="2027-07-03", time="19:00", doors="18:00", venue="Local Imaginario", city="Barcelona",
                 price_min=None, price_max=None, fees_included=False, currency="GBP", availability="on_sale"),
    "taquilla": dict(date="2027-09-18", time="21:00", doors="20:15", venue="Sala Muestra", city="Bilbao",
                     price_min=15.0, price_max=40.0, fees_included=True, currency="EUR", availability="on_sale"),
    "entradas_com": dict(date="2026-12-23", time="20:30", doors=None, venue="Auditorio El Greco", city="Toledo",
                         price_min=44.0, price_max=44.0, fees_included=None, currency="EUR", availability="on_sale"),
}


@pytest.mark.parametrize("provider", sorted(EXPECTED))
def test_extract_contract(provider):
    info = extract(load(provider), URLS[provider])
    assert isinstance(info, TicketInfo)
    for field, value in EXPECTED[provider].items():
        assert getattr(info, field) == value, field


def test_non_eur_currency_gives_no_price_and_a_warning():
    info = extract(load("dice"), URLS["dice"])
    assert info.price_min is None and info.price_max is None
    assert any("GBP" in w for w in info.warnings)


@pytest.mark.parametrize("provider", sorted(EXPECTED))
def test_sold_out_variant(provider):
    assert extract(load(f"{provider}_sold_out"), URLS[provider]).availability == "sold_out"


@pytest.mark.parametrize("provider", sorted(EXPECTED))
def test_no_price_variant_keeps_the_rest(provider):
    info = extract(load(f"{provider}_no_price"), URLS[provider])
    assert info.price_min is None and info.price_max is None
    assert info.date == EXPECTED[provider]["date"]
    assert info.venue == EXPECTED[provider]["venue"]


def test_event_status_cancelled_and_postponed():
    assert extract(load("woutick_cancelled"), URLS["woutick"]).availability == "cancelled"
    assert extract(load("woutick_postponed"), URLS["woutick"]).availability == "postponed"


@pytest.mark.parametrize("name", ["empty", "broken"])
def test_page_without_data_gives_empty_info(name):
    info = extract(load(name), "https://woutick.com/x")
    assert info == TicketInfo()
    assert info.date is None and info.price_min is None and info.availability is None


@pytest.mark.parametrize("html", ["", "<<<>>>", "<script type='application/ld+json'>[1, 2]</script>"])
def test_garbage_does_not_raise(html):
    assert extract(html, "https://dice.fm/x") == TicketInfo()


@pytest.mark.parametrize("provider", sorted(URLS))
def test_detect_provider_by_host(provider):
    assert detect_provider(URLS[provider]) == provider


def test_detect_provider_unknown_host():
    assert detect_provider("https://unknown.example/event") is None
    assert detect_provider("not a url") is None
    assert detect_provider(None) is None


def test_availability_vocabulary_is_closed():
    assert set(AVAILABILITIES) == {"on_sale", "limited", "sold_out", "cancelled", "postponed", "not_on_sale_yet"}


# --- hfmn_crew: price from the visible text (BOLO-82) ---

HFMN_URL = "https://tickets.hfmncrew.com/web/?menu=1162&pagina=entradas&item=62957&siteID=hfmncrew"


def test_hfmn_selector_text_gives_price_and_fees():
    info = extract(load("hfmn_crew_selector"), HFMN_URL)
    assert (info.price_min, info.price_max, info.fees, info.currency) == (30.0, 30.0, 3.0, "EUR")
    assert info.fees_included is False  # the pack (40 EUR) is ignored


def test_hfmn_selector_decimal_comma_and_sold_out():
    info = extract(load("hfmn_crew_selector_sold_out"), HFMN_URL)
    assert (info.price_min, info.fees) == (25.0, 2.0)
    assert info.availability == "sold_out"


def test_hfmn_static_shell_has_no_price_and_warns():
    info = extract(load("hfmn_crew_static"), HFMN_URL)
    assert (info.price_min, info.price_max, info.fees, info.fees_included) == (None, None, None, None)
    assert any("client-rendered" in w for w in info.warnings)


def test_hfmn_json_ld_price_has_priority_over_text():
    info = extract(load("hfmn_crew"), HFMN_URL)
    assert (info.price_min, info.price_max) == (12.0, 15.0)


def test_text_fallback_only_for_hfmn():
    info = extract(load("hfmn_crew_selector"), "https://www.universe.com/events/x")
    assert info.price_min is None and info.fees is None


# --- entradas.com: provider "manual" (BOLO-103) ---

def test_entradas_com_blocked_page_gives_empty_info_without_failing():
    info = extract(load("entradas_com_blocked"), URLS["entradas_com"])
    assert info.date is None and info.price_min is None and info.availability is None
    assert info.warnings  # never a false "verified": the monitor tells the page had no data


# --- Hora y puertas (BOLO-84) ---

def test_doors_only_json_ld_keeps_time_empty():
    info = extract(load("woutick_doors_only"), URLS["woutick"])
    assert (info.time, info.doors) == (None, "19:30")


def test_visible_text_gives_doors_and_time_and_midnight_is_ignored():
    info = extract(load("universe_text_times"), URLS["universe"])
    assert (info.time, info.doors) == ("21:00", "19:30")


def test_text_fallback_does_not_override_json_ld():
    html = load("universe_text_times").replace("T00:00:00", "T22:00:00")
    assert extract(html, URLS["universe"]).time == "22:00"


def test_text_without_labels_is_not_a_time():
    html = load("universe_text_times").replace("Puertas 19:30", "").replace("Inicio 21:00", "") + "<p>Abierto de 10:00 a 14:00. Reserva antes de las 12:00</p>"
    info = extract(html, URLS["universe"])
    assert (info.time, info.doors) == (None, None)


def test_doors_after_start_is_discarded_with_warning():
    html = load("universe_text_times").replace("Puertas 19:30", "Puertas 22:00")
    info = extract(html, URLS["universe"])
    assert info.doors is None and info.time == "21:00" and info.warnings


def test_dotted_date_is_not_a_time():
    html = load("universe_text_times").replace("Inicio 21:00", "Inicio 12.05.2027")
    assert extract(html, URLS["universe"]).time is None


def test_h_separator_is_accepted():
    html = load("universe_text_times").replace("Inicio 21:00", "Inicio 21h00")
    assert extract(html, URLS["universe"]).time == "21:00"


def test_midnight_doors_are_ignored():
    html = load("universe_text_times").replace("Puertas 19:30", "Puertas 00:00")
    assert extract(html, URLS["universe"]).doors is None


def test_late_night_start_keeps_evening_doors():
    html = load("universe_text_times").replace("Puertas 19:30", "Puertas 22:00").replace("Inicio 21:00", "Inicio 00:30")
    info = extract(html, URLS["universe"])
    assert (info.time, info.doors) == ("00:30", "22:00")


# --- BOLO-145: limited and sale start ---

@pytest.mark.parametrize("name,availability", [("woutick_limited", "limited"), ("woutick_instock", "on_sale"),
                                               ("woutick_sold_out", "sold_out"), ("woutick_preorder_validfrom", "not_on_sale_yet")])
def test_availability_from_offers(name, availability):
    assert extract(load(name), URLS["woutick"]).availability == availability


def test_valid_from_is_converted_to_madrid_time():
    # 09:00 UTC in January = 10:00 in Madrid
    assert extract(load("woutick_preorder_validfrom"), URLS["woutick"]).on_sale_at == "2027-01-10T10:00"


def test_no_valid_from_means_no_on_sale_at():
    assert extract(load("woutick"), URLS["woutick"]).on_sale_at is None


def test_valid_from_without_time_is_not_proposed():
    html = load("woutick_preorder_validfrom").replace("2027-01-10T09:00:00Z", "2027-01-10")
    assert extract(html, URLS["woutick"]).on_sale_at is None


def test_limited_expires_after_three_days():
    from src.ticketing import LIMITED_STALE_AFTER_DAYS, effective_availability
    import datetime as dt
    check = {"availability": "limited", "checked_on": "2026-12-04"}
    assert effective_availability(check, dt.date(2026, 12, 7)) == "limited"
    assert effective_availability(check, dt.date(2026, 12, 8)) == "on_sale"
    assert effective_availability({"availability": "sold_out", "checked_on": "2020-01-01"}, dt.date(2026, 12, 8)) == "sold_out"
    assert effective_availability(None, dt.date(2026, 12, 8)) is None
    ts = (Path(__file__).resolve().parent.parent / "web/src/shared/sale-state.ts").read_text(encoding="utf-8")
    import re
    assert int(re.search(r"LIMITED_STALE_AFTER_DAYS = (\d+)", ts).group(1)) == LIMITED_STALE_AFTER_DAYS
