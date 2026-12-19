import pytest

from src import source_reader as sr


def test_fetch_solo_https():
    with pytest.raises(ValueError):
        sr.fetch("http://example.com/", opener=lambda *a: b"x")


def test_fetch_tope_de_tamano_e_inyeccion_del_opener():
    assert sr.fetch("https://example.com/", opener=lambda u, t, m: b"hola") == "hola"
    with pytest.raises(ValueError):
        sr.fetch("https://example.com/", opener=lambda u, t, m: b"x" * 11, max_bytes=10)


def test_read_text_ignora_script_y_sanitize_limpia():
    html = "<p>Hola <b>mundo</b></p><script>alert(1)</script>"
    assert sr.read_text(html) == "Hola mundo"
    assert sr.sanitize("<b>a</b>\x00 b > <c") == "a b c"
    assert len(sr.sanitize("x" * 500, 50)) == 50
    assert sr.sanitize(None) == ""


def test_no_sigue_redirecciones():
    import urllib.request
    with pytest.raises(ValueError):
        sr._NoRedirect().redirect_request(None, None, 302, "", {}, "https://otro.example/")
    assert issubclass(sr._NoRedirect, urllib.request.HTTPRedirectHandler)
    with pytest.raises(ValueError):
        sr._urlopen("http://example.com/", 1, 10)
