"""BOLO-145: --only-hot only rechecks concerts that may change soon."""
import datetime as dt
import json

from src import ticket_monitor

TODAY = dt.date(2026, 12, 8)
URL = "https://woutick.com/es/entradas/x"


def concert(date="2027-06-01", **kw):
    return {"date": date, "city": "Madrid", "venue": "Sala", "ticket_url": URL, **kw}


def sale(**kw):
    return {"sale": {"source": "https://e.org/s", "checked_on": "2026-12-01", **kw}}


def test_hot_rules():
    hot = ticket_monitor.hot_concert
    assert hot(concert(**sale(on_sale_at="2026-12-10T10:00")), TODAY)  # 48 h
    assert not hot(concert(**sale(on_sale_at="2026-12-20T10:00")), TODAY)
    assert hot(concert(**sale(presales=[{"starts_at": "2026-12-09T10:00"}])), TODAY)
    assert hot(concert(**sale(presales=[{"starts_at": "2027-01-20T10:00", "registration_ends_at": "2026-12-09T10:00"}])), TODAY)
    assert hot(concert(ticket_check={"state": "ok", "availability": "limited"}), TODAY)
    assert hot(concert(date="2026-12-20", status="sold_out"), TODAY)
    assert not hot(concert(date="2027-03-20", status="sold_out"), TODAY)
    assert not hot(concert(), TODAY)


def test_only_hot_skips_the_rest_and_reports_the_mode(tmp_path):
    concerts = [concert(date="2027-06-01"), concert(date="2026-12-20", status="sold_out")]
    (tmp_path / "band.json").write_text(json.dumps({"slug": "band", "concerts": concerts}), encoding="utf-8")
    asked = []

    def fetcher(url):
        asked.append(url)
        return False, ""

    results = ticket_monitor.run(tmp_path, TODAY, fetcher=fetcher, pause=0, only_hot=True)
    assert [r["date"] for r in results] == ["2026-12-20"] and len(asked) == 1
    report = ticket_monitor.build_report(results, only_hot=True)
    assert report["only_hot"] is True and "only hot" in ticket_monitor.render_text(report)
    assert len(ticket_monitor.run(tmp_path, TODAY, fetcher=fetcher, pause=0)) == 2


def test_cli_accepts_only_hot_and_today(tmp_path, capsys):
    (tmp_path / "band.json").write_text(json.dumps({"slug": "band", "concerts": [concert()]}), encoding="utf-8")
    page = tmp_path / "pages"
    page.mkdir()
    assert ticket_monitor.main(["--offline", str(page), "--data-dir", str(tmp_path), "--only-hot", "--today", "2026-12-08", "--json"]) == 0
    assert json.loads(capsys.readouterr().out)["only_hot"] is True
