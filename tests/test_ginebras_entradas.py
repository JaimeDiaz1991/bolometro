"""BOLO-83: los conciertos de Ginebras con venta abierta llevan enlace de entradas."""
import json
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data" / "bands" / "ginebras.json"
AGREGADORES = ("songkick.", "laganzua.", "taquilla.com")


def _concerts():
    return {c["date"]: c for c in json.loads(DATA.read_text(encoding="utf-8"))["concerts"]}


def test_cinco_conciertos_tienen_ticket_url_oficial():
    c = _concerts()
    for fecha in ("2027-02-05", "2027-02-27", "2027-03-12", "2027-03-13", "2027-04-24"):
        url = c[fecha]["ticket_url"]
        assert url and url.startswith("https://"), fecha
        assert not any(a in url for a in AGREGADORES), fecha


def test_santiago_reprogramado_usa_notes_y_no_venue():
    s = _concerts()["2027-02-05"]
    assert s["venue"] == "Sala Capitol"
    assert s["time"] == "21:00"
    assert "Fecha reprogramada" in s["notes"]
