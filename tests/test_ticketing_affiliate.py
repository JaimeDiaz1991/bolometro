"""unwrap_affiliate: cleans affiliate/tracking wrappers from ticket URLs (pure, no network)."""
import pytest

from src.ticketing import unwrap_affiliate

TARGET = "https://www.entradas.com/artist/celtas-cortos/barcelona-1"


def test_awin_cread_gives_ued_target():
    url = "https://www.awin1.com/cread.php?awinmid=123&awinaffid=456&clickref=x&ued=https%3A%2F%2Fwww.entradas.com%2Fartist%2Fceltas-cortos%2Fbarcelona-1"
    assert unwrap_affiliate(url) == TARGET


def test_evyy_gives_u_target():
    url = "https://ticketmaster.evyy.net/c/123/456/789?u=https%3A%2F%2Fwww.ticketmaster.es%2Fevent%2F1&irclickid=abc"
    assert unwrap_affiliate(url) == "https://www.ticketmaster.es/event/1"


def test_tradedoubler_gives_url_target():
    url = "https://clk.tradedoubler.com/click?p=1&a=2&url=https%3A%2F%2Fexample.org%2Fe%2F1"
    assert unwrap_affiliate(url) == "https://example.org/e/1"


def test_nested_and_double_encoded():
    inner = "https%253A%252F%252Fwww.entradas.com%252Fartist%252Fceltas-cortos%252Fbarcelona-1"
    assert unwrap_affiliate(f"https://www.awin1.com/cread.php?ued={inner}") == TARGET
    wrapped = "https://www.awin1.com/cread.php?ued=" + "https%3A%2F%2Fx.evyy.net%2Fc%2F1%3Fu%3D" + "https%253A%252F%252Fwww.entradas.com%252Fa"
    assert unwrap_affiliate(wrapped) == "https://www.entradas.com/a"


def test_tracking_params_are_removed_and_the_rest_kept():
    url = "https://woutick.com/es/e/x?utm_source=a&id=7&affid=3&fbclid=z&gclid=1&awc=2&b=%C3%B1"
    assert unwrap_affiliate(url) == "https://woutick.com/es/e/x?id=7&b=%C3%B1"


def test_target_loses_its_own_tracking():
    url = "https://www.awin1.com/cread.php?ued=https%3A%2F%2Fwww.entradas.com%2Fa%3Futm_medium%3Dx%26id%3D1"
    assert unwrap_affiliate(url) == "https://www.entradas.com/a?id=1"


@pytest.mark.parametrize("url", [
    "https://woutick.com/es/e/x?id=7",
    "https://www.entradas.com/artist/a#info",
    "https://example.org/",
])
def test_not_affiliate_is_returned_unchanged(url):
    assert unwrap_affiliate(url) == url


@pytest.mark.parametrize("url", [
    "https://www.awin1.com/cread.php?ued=http%3A%2F%2Fexample.org%2Fa",  # target not https
    "https://www.awin1.com/cread.php?ued=javascript%3Aalert(1)",
    "https://www.awin1.com/cread.php?awinmid=1",  # no target
])
def test_unusable_target_returns_original(url):
    assert unwrap_affiliate(url) == url


@pytest.mark.parametrize("value", [None, "", "   ", 5])
def test_empty_or_not_text_is_returned_as_is(value):
    assert unwrap_affiliate(value) == value


def test_non_https_is_returned_unchanged():
    assert unwrap_affiliate("http://example.org/a?utm_source=x") == "http://example.org/a?utm_source=x"


@pytest.mark.parametrize("url", [
    "https://www.awin1.com/cread.php?ued=https%3A%2F%2Fwww.entradas.com%2Fa%3Fid%3D1",
    "https://x.evyy.net/c/1?u=https%3A%2F%2Fwww.ticketmaster.es%2Fe",
    "https://woutick.com/e?utm_source=a",
])
def test_idempotent(url):
    once = unwrap_affiliate(url)
    assert unwrap_affiliate(once) == once


@pytest.mark.parametrize("url", [
    "https://evilawin1.com/cread.php?ued=https%3A%2F%2Fwww.entradas.com%2Fa",
    "https://awin1.com.evil.example/cread.php?ued=https%3A%2F%2Fwww.entradas.com%2Fa",
    "https://notevyy.net/c/1?u=https%3A%2F%2Fwww.entradas.com%2Fa",
])
def test_lookalike_hosts_are_not_unwrapped(url):
    assert unwrap_affiliate(url) == url


def test_uppercase_encoded_scheme_is_unwrapped():
    url = "https://www.awin1.com/cread.php?ued=HTTPS%3A%2F%2Fwww.entradas.com%2Fa"
    assert unwrap_affiliate(url) == "https://www.entradas.com/a"


def test_repeated_param_uses_the_first_and_never_crashes():
    url = "https://www.awin1.com/cread.php?ued=https%3A%2F%2Fwww.entradas.com%2Fa&ued=https%3A%2F%2Fevil.example%2F"
    assert unwrap_affiliate(url) == "https://www.entradas.com/a"


def test_fragment_is_kept_and_not_parsed_as_param():
    assert unwrap_affiliate("https://www.entradas.com/a?id=1&utm_source=x#info") == "https://www.entradas.com/a?id=1#info"
    url = "https://www.awin1.com/cread.php?awinmid=1#ued=https%3A%2F%2Fwww.entradas.com%2Fa"
    assert unwrap_affiliate(url) == url


@pytest.mark.parametrize("name", ["affair", "affinity", "afford"])
def test_params_that_merely_start_with_aff_are_kept(name):
    url = f"https://woutick.com/es/e/x?{name}=1&id=7"
    assert unwrap_affiliate(url) == url
