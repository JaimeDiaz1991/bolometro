"""BOLO-145: several official channels per concert (no network: injected fetcher)."""
import datetime as dt
import json
from pathlib import Path

from src import ticket_monitor

FIX = Path(__file__).resolve().parent / "fixtures" / "ticketing"
TODAY = dt.date(2026, 12, 8)
MAIN = "https://woutick.com/es/entradas/banda"
OTHER = "https://dice.fm/event/banda"
SOLD = (FIX / "woutick_sold_out.html").read_text(encoding="utf-8")
OPEN = (FIX / "woutick.html").read_text(encoding="utf-8")


def concert(**kw):
    return {"date": "2027-03-13", "city": "Zaragoza", "venue": "Sala Ejemplo", "ticket_url": MAIN,
            "status": "sold_out", "source": "https://e.org/a", "checked_on": "2026-12-01",
            "sale": {"source": "https://e.org/s", "checked_on": "2026-12-01",
                     "channels": [{"kind": "ticketer", "name": "Dice", "url": OTHER}]}, **kw}


def run(tmp_path, pages):
    (tmp_path / "band.json").write_text(json.dumps({"slug": "band", "concerts": [concert()]}), encoding="utf-8")

    def fetcher(url):
        return pages[url]

    results = ticket_monitor.run(tmp_path, TODAY, write=True, fetcher=fetcher, pause=0)
    saved = json.loads((tmp_path / "band.json").read_text(encoding="utf-8"))["concerts"][0]
    return saved, results


def test_channels_to_fetch_skip_repeated_unknown_and_not_fetched():
    c = concert()
    c["sale"]["channels"] += [{"kind": "ticketer", "name": "x", "url": MAIN},
                              {"kind": "other", "name": "y", "url": "https://unknown.example/a"},
                              {"kind": "ticketer", "name": "z", "url": "https://www.entradas.com/event/a-1/"},
                              {"kind": "box_office", "name": "t", "url": None}]
    assert ticket_monitor.channel_urls(c) == [OTHER]


def test_sold_out_only_if_every_channel_is_sold_out(tmp_path):
    saved, _ = run(tmp_path, {MAIN: (True, SOLD), OTHER: (True, SOLD)})
    assert saved["status"] == "sold_out" and saved["ticket_check"]["availability"] == "sold_out"


def test_one_channel_on_sale_wins_and_it_is_back_on_sale(tmp_path):
    saved, results = run(tmp_path, {MAIN: (True, SOLD), OTHER: (True, OPEN)})
    assert "status" not in saved and saved["ticket_check"]["availability"] == "on_sale"
    assert saved["history"][0]["to"] == "on_sale"
    report = ticket_monitor.build_report(results)
    assert report["back_on_sale"] == [{"band": "band", "date": "2027-03-13", "channel": "woutick.com"}]
    assert "Back on sale: 1" in ticket_monitor.render_text(report)


def test_a_channel_with_403_does_not_count_as_checked(tmp_path):
    saved, _ = run(tmp_path, {MAIN: (True, SOLD), OTHER: (None, "")})
    # The sold out page is not enough to say sold out for sure: availability stays unknown, status untouched
    assert saved["status"] == "sold_out" and "availability" not in saved["ticket_check"]


def test_a_403_channel_does_not_hide_an_on_sale_page(tmp_path):
    saved, _ = run(tmp_path, {MAIN: (True, OPEN), OTHER: (None, "")})
    assert saved["ticket_check"]["availability"] == "on_sale"


def test_on_sale_mismatch_is_reported(tmp_path):
    pre = (FIX / "woutick_preorder.html").read_text(encoding="utf-8")
    c = concert(status="scheduled")
    c["sale"]["on_sale_at"] = "2027-01-12T10:00"
    (tmp_path / "band.json").write_text(json.dumps({"slug": "band", "concerts": [c]}), encoding="utf-8")
    results = ticket_monitor.run(tmp_path, TODAY, fetcher=lambda url: (True, pre), pause=0)
    report = ticket_monitor.build_report(results)
    assert report["on_sale_mismatch"] == [
        {"band": "band", "date": "2027-03-13", "expected": "2027-01-12T10:00", "found": "2027-01-10T09:00"}]
    assert "on_sale_at differs" in ticket_monitor.render_text(report)
