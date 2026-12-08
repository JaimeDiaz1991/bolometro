"""BOLO-156: Entradas.com blocks automated reads, so --online does not fetch it and never marks it broken."""
import datetime as dt
import json
from urllib.parse import quote

import pytest

from src import ticket_monitor

TODAY = dt.date(2026, 12, 8)
URL = "https://www.entradas.com/event/1"
AFFILIATE_URL = "https://www.awin1.com/cread.php?awinmid=1&ued=" + quote(URL, safe="")
CONCERT = {
    "date": "2027-01-15", "city": "Madrid", "venue": "Sala", "status": "scheduled",
    "ticket_url": URL,
    "price": {"min": 20, "currency": "EUR", "source": URL, "checked_on": "2026-12-01"},
    "ticket_check": {"state": "ok", "checked_on": "2026-12-01", "source": URL},
}


def _run(tmp_path, concert, **kwargs):
    path = tmp_path / "band.json"
    path.write_text(json.dumps({"slug": "band", "concerts": [concert]}), encoding="utf-8")
    results = ticket_monitor.run(tmp_path, TODAY, write=True, pause=0, **kwargs)
    return json.loads(path.read_text(encoding="utf-8"))["concerts"][0], ticket_monitor.build_report(results)


def _spy():
    calls = []

    def fetcher(url):
        calls.append(url)
        return False, ""

    return calls, fetcher


@pytest.mark.parametrize("concert", [CONCERT, {k: v for k, v in CONCERT.items() if k != "ticket_check"}],
                         ids=["with_ticket_check", "without_ticket_check"])
def test_entradas_is_not_fetched_and_stays_untouched(tmp_path, concert):
    calls, fetcher = _spy()
    saved, report = _run(tmp_path, concert, fetcher=fetcher)
    assert calls == []
    assert saved == concert
    assert [a["kind"] for a in report["alerts"]] == ["unverified"]
    assert report["alerts"][0]["detail"] == f"manual provider, not fetched: {URL}"


def test_affiliate_link_to_entradas_is_not_fetched(tmp_path):
    calls, fetcher = _spy()
    saved, report = _run(tmp_path, {**CONCERT, "ticket_url": AFFILIATE_URL}, fetcher=fetcher)
    assert calls == []
    assert saved == CONCERT  # saved unwrapped
    assert [a["kind"] for a in report["alerts"]] == ["unverified"]


def test_skipped_entradas_does_not_cause_a_pause(tmp_path, monkeypatch):
    pauses = []
    monkeypatch.setattr(ticket_monitor.time, "sleep", pauses.append)
    other = {**CONCERT, "date": "2027-01-16", "ticket_url": "https://tickets.example/e/1"}
    (tmp_path / "band.json").write_text(json.dumps({"slug": "band", "concerts": [CONCERT, other]}), encoding="utf-8")
    calls, fetcher = _spy()
    ticket_monitor.run(tmp_path, TODAY, fetcher=fetcher)
    assert calls == [other["ticket_url"]]
    assert pauses == []


def test_hfmn_crew_is_still_fetched_online(tmp_path):
    url = "https://hfmncrew.com/e/1"
    assert ticket_monitor.detect_provider(url) == "hfmn_crew"
    calls, fetcher = _spy()
    _run(tmp_path, {**CONCERT, "ticket_url": url}, fetcher=fetcher)
    assert calls == [url]


def test_timeout_of_another_provider_is_still_broken(tmp_path, monkeypatch):
    def urlopen(request, timeout):
        raise TimeoutError

    monkeypatch.setattr(ticket_monitor.urllib.request, "urlopen", urlopen)
    saved, report = _run(tmp_path, {**CONCERT, "ticket_url": "https://tickets.example/e/1"})
    assert saved["ticket_check"]["state"] == "broken"
    assert [a["kind"] for a in report["alerts"]] == ["broken_link"]
