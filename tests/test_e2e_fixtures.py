"""BOLO-233: the synthetic e2e data (e2e/fixtures/data) passes the same validation as data/."""
import datetime as dt
import json
from pathlib import Path

from src.concerts import check_ticket_notes, load_bands, load_styles
from src.festivals import check_festival_refs, load_festivals
from src.venues import load_venue_coords, missing_cities

FIXTURES = Path(__file__).resolve().parent.parent / "e2e" / "fixtures" / "data"
FIXED_TODAY = dt.date(2026, 12, 10)  # e2e/fixtures/now.js


def test_fixture_bands_and_styles_are_valid():
    bands = load_bands(FIXTURES / "bands", load_styles(FIXTURES / "styles.json"))
    assert len(bands) == 5
    concerts = [(slug, c) for slug, (_, cs) in bands.items() for c in cs]
    check_ticket_notes(concerts, FIXED_TODAY)
    check_festival_refs([c for _, c in concerts], load_festivals(FIXTURES / "festivals.json"))


def test_fixture_coords_cover_every_city():
    coords = load_venue_coords(FIXTURES / "venues-coords.json")
    raw = [json.loads(p.read_text(encoding="utf-8")) for p in sorted((FIXTURES / "bands").glob("*.json"))]
    assert missing_cities(coords, raw) == []
