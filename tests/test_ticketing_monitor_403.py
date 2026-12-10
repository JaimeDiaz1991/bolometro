"""BOLO-118: a 403 means the site rejects the monitor, not that the link is broken."""
import datetime as dt
import io
import json
import urllib.error

import pytest

from src import ticket_monitor

TODAY = dt.date(2026, 12, 8)
CONCERT = {
    "date": "2027-01-15", "city": "Madrid", "venue": "Sala", "status": "scheduled",
    "ticket_url": "https://tickets.example/e/1",
    "price": {"min": 20, "currency": "EUR", "source": "https://tickets.example/e/1", "checked_on": "2026-12-01"},
    "ticket_check": {"state": "ok", "checked_on": "2026-12-01", "source": "https://tickets.example/e/1"},
}


def _http_error(monkeypatch, code):
    def urlopen(request, timeout):
        raise urllib.error.HTTPError(request.full_url, code, "error", {}, io.BytesIO())

    monkeypatch.setattr(ticket_monitor.urllib.request, "urlopen", urlopen)


def _run(tmp_path):
    path = tmp_path / "band.json"
    path.write_text(json.dumps({"slug": "band", "concerts": [CONCERT]}), encoding="utf-8")
    results = ticket_monitor.run(tmp_path, TODAY, write=True, pause=0)
    return json.loads(path.read_text(encoding="utf-8"))["concerts"][0], ticket_monitor.build_report(results)


def test_403_leaves_the_concert_untouched_and_reports_unverified(tmp_path, monkeypatch):
    _http_error(monkeypatch, 403)
    concert, report = _run(tmp_path)
    assert concert == CONCERT
    assert [a["kind"] for a in report["alerts"]] == ["unverified"]
    assert "[unverified] band 2027-01-15" in ticket_monitor.render_text(report)


@pytest.mark.parametrize("code", [404, 410, 500])
def test_other_http_errors_are_still_broken(tmp_path, monkeypatch, code):
    _http_error(monkeypatch, code)
    concert, report = _run(tmp_path)
    assert concert["ticket_check"]["state"] == "broken"
    assert [a["kind"] for a in report["alerts"]] == ["broken_link"]


def test_403_keeps_availability_and_status(tmp_path, monkeypatch):
    _http_error(monkeypatch, 403)
    sold = {**CONCERT, "status": "sold_out", "ticket_check": {**CONCERT["ticket_check"], "availability": "sold_out"}}
    (tmp_path / "band.json").write_text(json.dumps({"slug": "band", "concerts": [sold]}), encoding="utf-8")
    ticket_monitor.run(tmp_path, TODAY, write=True, pause=0)
    saved = json.loads((tmp_path / "band.json").read_text(encoding="utf-8"))["concerts"][0]
    assert saved == sold
