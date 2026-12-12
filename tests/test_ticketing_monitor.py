"""Ticket monitor: report and CLI (offline, no network)."""
import datetime as dt
import json
import shutil
from pathlib import Path

import pytest

from src import ticket_monitor
from src.ticket_monitor import build_report, render_text

FIXTURES = Path(__file__).resolve().parent / "fixtures" / "ticketing"
TODAY = "2026-12-04"


def result(**kw):
    base = dict(band="a", date="2027-03-13", ticket_url="https://woutick.com/x", url_ok=True, verdict="ok",
                alerts=[], availability="on_sale", price_fresh=True)
    base.update(kw)
    return base


def test_report_percentages_counts_and_alerts():
    results = [
        result(),
        result(price_fresh=False, availability="sold_out"),
        result(url_ok=False, verdict="unverifiable", availability=None, price_fresh=False,
               alerts=[{"kind": "broken_link", "band": "a", "date": "2027-03-13", "detail": "unreachable"}]),
        result(verdict="mismatch", price_fresh=False,
               alerts=[{"kind": "mismatch", "band": "a", "date": "2027-03-13", "detail": "date"}]),
    ]
    report = build_report(results)
    assert report["total"] == 4
    assert report["link_valid_pct"] == 50.0  # broken and mismatch are not valid
    assert report["price_verified_pct"] == 25.0
    assert report["availability"] == {"on_sale": 2, "sold_out": 1, "unknown": 1}
    assert [a["kind"] for a in report["alerts"]] == ["broken_link", "mismatch"]
    assert json.loads(json.dumps(report)) == report  # JSON serializable


def test_report_without_results():
    report = build_report([])
    assert report["total"] == 0 and report["link_valid_pct"] == 0.0 and report["alerts"] == []


def test_render_text_mentions_figures_and_alerts():
    text = render_text(build_report([result(verdict="mismatch", alerts=[
        {"kind": "mismatch", "band": "band-x", "date": "2027-03-13", "detail": "date: expected 1, found 2"}])]))
    assert "band-x" in text and "0.0%" in text and "mismatch" in text


# --- CLI ---

def make_data(tmp_path, ticket_url="https://woutick.com/es/entradas/banda-sintetica-uno", city="Zaragoza"):
    bands = tmp_path / "bands"
    bands.mkdir()
    band = {
        "slug": "synthetic", "name": "Synthetic", "styles": {"primary": "rock"}, "updated_on": "2026-12-01",
        "sources": ["https://example.org/agenda"],
        "concerts": [{"date": "2027-03-13", "time": "21:00", "city": city, "venue": "Sala Ejemplo",
                      "ticket_url": ticket_url, "source": "https://example.org/a", "checked_on": "2026-12-01"}],
    }
    (bands / "synthetic.json").write_text(json.dumps(band), encoding="utf-8")
    pages = tmp_path / "pages"
    pages.mkdir()
    shutil.copy(FIXTURES / "woutick.html", pages / "synthetic_2027-03-13.html")
    return bands, pages


def run_cli(tmp_path, *extra, bands=None, pages=None):
    return ticket_monitor.main(["--data-dir", str(bands), "--offline", str(pages), "--today", TODAY, *extra])


def test_cli_reports_without_modifying_data(tmp_path, capsys):
    bands, pages = make_data(tmp_path)
    before = (bands / "synthetic.json").read_text(encoding="utf-8")
    assert run_cli(tmp_path, "--json", bands=bands, pages=pages) == 0
    report = json.loads(capsys.readouterr().out)
    assert report["total"] == 1 and report["link_valid_pct"] == 100.0 and report["price_verified_pct"] == 100.0
    assert (bands / "synthetic.json").read_text(encoding="utf-8") == before


def test_cli_text_output_and_report_file(tmp_path, capsys):
    bands, pages = make_data(tmp_path)
    out_file = tmp_path / "monitor.md"
    assert run_cli(tmp_path, "--report", str(out_file), bands=bands, pages=pages) == 0
    assert "100.0%" in capsys.readouterr().out
    assert "100.0%" in out_file.read_text(encoding="utf-8")


def test_cli_write_applies_verification(tmp_path):
    bands, pages = make_data(tmp_path)
    assert run_cli(tmp_path, "--write", bands=bands, pages=pages) == 0
    concert = json.loads((bands / "synthetic.json").read_text(encoding="utf-8"))["concerts"][0]
    assert concert["ticket_check"]["state"] == "ok"
    assert concert["price"]["min"] == 18.0 and concert["price"]["checked_on"] == TODAY
    assert concert["price"]["source"] == concert["ticket_url"]


def test_cli_mismatch_is_reported_and_marked(tmp_path, capsys):
    bands, pages = make_data(tmp_path, city="Madrid")
    assert run_cli(tmp_path, "--json", "--write", bands=bands, pages=pages) == 0
    report = json.loads(capsys.readouterr().out)
    assert report["link_valid_pct"] == 0.0 and report["alerts"][0]["kind"] == "mismatch"
    concert = json.loads((bands / "synthetic.json").read_text(encoding="utf-8"))["concerts"][0]
    assert concert["ticket_check"]["state"] == "mismatch" and "price" not in concert


def test_cli_skips_concerts_without_saved_page_or_past(tmp_path, capsys):
    bands, pages = make_data(tmp_path)
    (pages / "synthetic_2027-03-13.html").unlink()
    run_cli(tmp_path, "--json", bands=bands, pages=pages)
    assert json.loads(capsys.readouterr().out)["total"] == 0


def test_online_requires_a_fetcher_and_offline_is_exclusive(tmp_path):
    with pytest.raises(SystemExit):
        ticket_monitor.main(["--online", "--offline", str(tmp_path)])


def test_fetch_uses_urlopen_with_timeout_and_generic_user_agent(monkeypatch):
    seen = {}

    class Response:
        status = 200
        def read(self): return b"<html></html>"
        def __enter__(self): return self
        def __exit__(self, *a): return False

    def fake_urlopen(request, timeout):
        seen["ua"] = request.get_header("User-agent")
        seen["timeout"] = timeout
        return Response()

    monkeypatch.setattr(ticket_monitor.urllib.request, "urlopen", fake_urlopen)
    assert ticket_monitor.fetch("https://woutick.com/x") == (True, "<html></html>")
    assert seen["timeout"] and "Bolometro" in seen["ua"] and "@" not in seen["ua"]


def test_fetch_failure_is_not_ok(monkeypatch):
    def boom(request, timeout):
        raise OSError("down")

    monkeypatch.setattr(ticket_monitor.urllib.request, "urlopen", boom)
    assert ticket_monitor.fetch("https://woutick.com/x") == (False, "")


# --- Cobertura y pendientes (BOLO-62) ---

def test_report_with_coverage_and_pending():
    bands = [{"slug": "a", "concerts": [
        {"date": "2027-03-13", "time": "21:00", "ticket_url": "https://t.example/x"},
        {"date": "2027-04-01"}]}]
    report = build_report([result()], bands, dt.date(2026, 12, 4))
    assert report["coverage"]["total"] == 2 and report["coverage"]["withTime"] == 1
    assert report["pending"] == [
        {"band": "a", "date": "2027-03-13", "missing": ["price"]},
        {"band": "a", "date": "2027-04-01", "missing": ["time", "price", "tickets"]}]
    text = render_text(report)
    assert "With time: 1/2 (50.0%)" in text and "a 2027-04-01: time, price, tickets" in text
    assert json.loads(json.dumps(report)) == report


def test_report_without_bands_has_no_coverage():
    assert "coverage" not in build_report([result()])
    assert "Coverage" not in render_text(build_report([result()]))


def test_cli_report_includes_coverage_even_for_concerts_without_url(tmp_path, capsys):
    bands = tmp_path / "bands"
    bands.mkdir()
    (bands / "s.json").write_text(json.dumps({"slug": "s", "concerts": [{"date": "2027-03-13"}]}), encoding="utf-8")
    pages = tmp_path / "pages"
    pages.mkdir()
    assert ticket_monitor.main(["--offline", str(pages), "--data-dir", str(bands), "--today", TODAY]) == 0
    assert "s 2027-03-13: time, price, tickets" in capsys.readouterr().out


# --- BOLO-102: afiliados, hora y futuros sin entradas ni nota ---

AWIN = "https://www.awin1.com/cread.php?awinmid=1&ued=https%3A%2F%2Fwoutick.com%2Fes%2Fentradas%2Fx%3Futm_source%3Da"


def test_cli_write_persists_the_unwrapped_url(tmp_path):
    bands, pages = make_data(tmp_path, ticket_url=AWIN)
    assert run_cli(tmp_path, "--write", bands=bands, pages=pages) == 0
    concert = json.loads((bands / "synthetic.json").read_text(encoding="utf-8"))["concerts"][0]
    assert concert["ticket_url"] == "https://woutick.com/es/entradas/x"
    assert concert["ticket_check"]["source"] == concert["ticket_url"]
    assert concert["price"]["source"] == concert["ticket_url"]


def test_cli_without_write_keeps_the_affiliate_url(tmp_path):
    bands, pages = make_data(tmp_path, ticket_url=AWIN)
    before = (bands / "synthetic.json").read_text(encoding="utf-8")
    run_cli(tmp_path, bands=bands, pages=pages)
    assert (bands / "synthetic.json").read_text(encoding="utf-8") == before


def test_run_fetches_the_unwrapped_url(tmp_path):
    bands, _ = make_data(tmp_path, ticket_url=AWIN)
    seen = []
    ticket_monitor.run(bands, dt.date(2026, 12, 4), fetcher=lambda u: (seen.append(u), (False, ""))[1], pause=0)
    assert seen == ["https://woutick.com/es/entradas/x"]


def test_report_lists_upcoming_concerts_without_url_or_note():
    bands = [{"slug": "a", "concerts": [
        {"date": "2027-03-13", "ticket_url": None},
        {"date": "2027-03-14", "ticket_url": None, "ticket_note": "free"},
        {"date": "2027-03-15", "ticket_url": "https://t.example/x"},
        {"date": "2026-01-01", "ticket_url": None}]}]
    report = build_report([], bands, dt.date(2026, 12, 4))
    assert report["no_ticket_info"] == [{"band": "a", "date": "2027-03-13"}]
    assert "Without ticket_url or ticket_note: 1" in render_text(report) and "a 2027-03-13" in render_text(report)


def test_run_checks_a_multiday_concert_that_has_started_but_not_ended(tmp_path):
    record = {"slug": "fest", "concerts": [{
        "date": "2027-01-01", "date_end": "2027-01-03", "city": "X", "venue": "Y",
        "ticket_url": "https://woutick.com/es/entradas/fest", "source": "https://example.org/", "checked_on": "2026-12-01"}]}
    (tmp_path / "fest.json").write_text(json.dumps(record), encoding="utf-8")
    seen = []
    ticket_monitor.run(tmp_path, dt.date(2027, 1, 2), fetcher=lambda u: seen.append(u) or (True, ""), pause=0)
    assert seen == ["https://woutick.com/es/entradas/fest"]
    seen.clear()
    ticket_monitor.run(tmp_path, dt.date(2027, 1, 4), fetcher=lambda u: seen.append(u) or (True, ""), pause=0)
    assert seen == []


# --- BOLO-103: entradas.com manual, caducidad de precios y huecos de precio ---

def band_with(*concerts, slug="synthetic"):
    return {"slug": slug, "concerts": list(concerts)}


def concert(date="2027-03-13", ticket_url="https://www.entradas.com/event/x-1/", price=None, **kw):
    c = {"date": date, "city": "Toledo", "venue": "Auditorio", "ticket_url": ticket_url, **kw}
    if price is not None:
        c["price"] = price
    return c


def price(checked_on, source="https://www.laganzua.net/conciertos/x-1"):
    return {"min": 44, "max": None, "currency": "EUR", "fees_included": None, "door_min": None,
            "source": source, "checked_on": checked_on}


TODAY_D = dt.date(2026, 12, 5)


def test_expiring_prices_border_7_days_and_expired():
    # checked_on + 14 days: 12-12 (7 left), 12-13 (8 left), 11-20 (expired 1 day ago)
    bands = [band_with(
        concert("2027-01-01", price=price("2026-11-28")),
        concert("2027-01-02", price=price("2026-11-29")),
        concert("2027-01-03", price=price("2026-11-20")),
    )]
    found = {e["date"]: e for e in ticket_monitor.expiring_prices(bands, TODAY_D)}
    assert set(found) == {"2027-01-01", "2027-01-03"}
    assert found["2027-01-01"]["days_left"] == 7 and found["2027-01-01"]["expired"] is False
    assert found["2027-01-01"]["expires_on"] == "2026-12-12"
    assert found["2027-01-03"]["days_left"] < 0 and found["2027-01-03"]["expired"] is True


def test_expiring_prices_ignores_past_and_no_price_and_marks_aggregator():
    bands = [band_with(
        concert("2026-12-01", price=price("2026-11-20")),  # past
        concert("2027-01-01"),  # no price
        concert("2027-01-02", price=price("2026-11-25")),  # aggregator source (other host than the ticket_url)
        concert("2027-01-03", ticket_url="https://woutick.com/e/1",
                price=price("2026-11-25", source="https://woutick.com/e/1")),
    )]
    found = ticket_monitor.expiring_prices(bands, TODAY_D)
    assert [e["date"] for e in found] == ["2027-01-02", "2027-01-03"]  # aggregator/manual first
    assert found[0]["provider"] == "entradas_com" and found[0]["aggregator"] is True
    assert found[1]["aggregator"] is False


def test_no_price_info_needs_ticket_url_without_price_or_reason():
    bands = [band_with(
        concert("2027-01-01"),  # listed
        concert("2027-01-02", price=price("2026-12-04")),
        concert("2027-01-03", status="sold_out"),
        concert("2027-01-04", status="cancelled"),
        concert("2027-01-05", ticket_note="free"),
        concert("2027-01-06", ticket_note="door_only"),
        concert("2027-01-07", ticket_url=None, ticket_note="no_official_seller"),
        concert("2026-11-01"),  # past
        concert("2027-01-08", price=""),  # empty price = unknown
    )]
    assert ticket_monitor.no_price_info(bands, TODAY_D) == [
        {"band": "synthetic", "date": "2027-01-01"}, {"band": "synthetic", "date": "2027-01-08"}]


def test_report_has_expiring_prices_and_no_price_and_text_shows_them():
    bands = [band_with(concert("2027-01-01"), concert("2027-01-02", price=price("2026-11-25")))]
    report = build_report([], bands, TODAY_D)
    assert [e["date"] for e in report["expiring_prices"]] == ["2027-01-02"]
    assert report["no_price"] == [{"band": "synthetic", "date": "2027-01-01"}]
    text = render_text(report)
    assert "Prices expiring within 7 days: 1" in text and "Upcoming without price or reason: 1" in text
    assert "synthetic 2027-01-02" in text


def test_cli_json_and_report_file_include_new_sections(tmp_path, capsys):
    bands, pages = make_data(tmp_path)
    data = json.loads((bands / "synthetic.json").read_text(encoding="utf-8"))
    data["concerts"].append(concert("2027-03-20", ticket_url="https://example.org/t"))
    (bands / "synthetic.json").write_text(json.dumps(data), encoding="utf-8")
    out_file = tmp_path / "monitor.md"
    run_cli(tmp_path, "--json", "--report", str(out_file), bands=bands, pages=pages)
    report = json.loads(capsys.readouterr().out)
    assert report["expiring_prices"] == [] and [m["date"] for m in report["no_price"]] == ["2027-03-13", "2027-03-20"]
    assert "Upcoming without price or reason: 2" in out_file.read_text(encoding="utf-8")


def test_cli_entradas_com_offline_fixture_and_write_keeps_missing_price(tmp_path):
    bands, pages = make_data(tmp_path, ticket_url="https://www.entradas.com/event/x-21343580/", city="Toledo")
    data = json.loads((bands / "synthetic.json").read_text(encoding="utf-8"))
    data["concerts"][0].update(date="2026-12-23", venue="Auditorio El Greco", time="20:30")
    (bands / "synthetic.json").write_text(json.dumps(data), encoding="utf-8")
    (pages / "synthetic_2027-03-13.html").unlink()
    shutil.copy(FIXTURES / "entradas_com.html", pages / "synthetic_2026-12-23.html")
    assert run_cli(tmp_path, "--write", bands=bands, pages=pages) == 0
    c = json.loads((bands / "synthetic.json").read_text(encoding="utf-8"))["concerts"][0]
    assert c["ticket_check"]["state"] == "ok" and c["price"]["min"] == 44.0


def test_cli_entradas_com_blocked_page_does_not_touch_price(tmp_path, capsys):
    bands, pages = make_data(tmp_path, ticket_url="https://www.entradas.com/event/x-21343580/")
    shutil.copy(FIXTURES / "entradas_com_blocked.html", pages / "synthetic_2027-03-13.html")
    run_cli(tmp_path, "--json", "--write", bands=bands, pages=pages)
    report = json.loads(capsys.readouterr().out)
    assert any(a["kind"] == "warning" for a in report["alerts"])
    c = json.loads((bands / "synthetic.json").read_text(encoding="utf-8"))["concerts"][0]
    assert "price" not in c


def test_real_data_toledo_has_price_and_report_is_consistent():
    today = dt.date(2026, 12, 5)
    bands = ticket_monitor.load_bands(ticket_monitor.DEFAULT_DATA_DIR)
    missing = ticket_monitor.no_price_info(bands, today)
    assert {"band": "raimundo-amador", "date": "2026-12-23"} not in missing
    assert build_report([], bands, today)["no_price"] == missing
    toledo = next(c for b in bands if b["slug"] == "raimundo-amador" for c in b["concerts"] if c["city"] == "Toledo")
    assert toledo["price"]["min"] == 44 and toledo["price"]["source"].startswith("https://www.laganzua.net/")


def test_report_lists_doors_only_concerts():
    bands = [{"slug": "a", "concerts": [
        {"date": "2027-03-13", "doors": "19:30"},
        {"date": "2027-03-14", "time": "21:00", "doors": "19:30"},
        {"date": "2027-03-15"}]}]
    report = build_report([result()], bands, dt.date(2026, 12, 4))
    assert report["doors_only"] == [{"band": "a", "date": "2027-03-13", "doors": "19:30"}]


# --- BOLO-145: channels, back on sale, only-hot ---

from src.ticket_monitor import is_hot, run  # noqa: E402

WOUTICK = "https://woutick.com/es/entradas/banda-sintetica-uno"
OTHER = "https://www.ticketvip.es/entradas/banda-sintetica-uno"
D = dt.date(2026, 12, 4)


def page(name):
    return (FIXTURES / f"{name}.html").read_text(encoding="utf-8")


def online_data(tmp_path, **extra):
    bands = tmp_path / "bands"
    bands.mkdir(parents=True)
    concert = {"date": "2027-03-13", "time": "21:00", "city": "Zaragoza", "venue": "Sala Ejemplo", "ticket_url": WOUTICK,
               "source": "https://example.org/a", "checked_on": "2026-12-01", **extra}
    (bands / "s.json").write_text(json.dumps({"slug": "s", "concerts": [concert]}), encoding="utf-8")
    return bands


def channel_sale(*urls):
    return {"source": "https://example.org/s", "checked_on": "2026-12-01",
            "channels": [{"kind": "online", "name": "Canal", "url": u, "note": None} for u in urls]}


class Fetcher:
    def __init__(self, pages):
        self.pages, self.calls = pages, []

    def __call__(self, url):
        self.calls.append(url)
        value = self.pages[url]
        return value if isinstance(value, tuple) else (True, page(value))


def written(bands):
    return json.loads((bands / "s.json").read_text(encoding="utf-8"))["concerts"][0]


def test_sold_out_needs_every_channel_sold_out():
    bands_pages = {WOUTICK: "woutick_sold_out", OTHER: "woutick_instock"}
    from src.ticket_monitor import combine_availability
    from src.ticketing import extract
    main = extract(page("woutick_sold_out"), WOUTICK)
    assert combine_availability(main, [extract(page("woutick_sold_out"), OTHER)]).availability == "sold_out"
    assert combine_availability(main, [extract(page("woutick_instock"), OTHER)]).availability == "on_sale"
    assert combine_availability(main, [extract(page("woutick_limited"), OTHER)]).availability == "limited"
    assert combine_availability(main, [extract("", OTHER)]).availability is None
    assert bands_pages


def test_run_one_channel_available_keeps_it_not_sold_out(tmp_path):
    bands = online_data(tmp_path, status="sold_out", sale=channel_sale(OTHER))
    fetcher = Fetcher({WOUTICK: "woutick_sold_out", OTHER: "woutick_instock"})
    results = run(bands, D, write=True, fetcher=fetcher, pause=0)
    assert "status" not in written(bands) and results[0]["back_on_sale"] is True
    assert report_lists(results, "back_on_sale") == [{"band": "s", "date": "2027-03-13"}]
    assert "Vuelven a salir" in render_text(build_report(results))


def report_lists(results, key):
    return build_report(results)[key]


def test_run_all_channels_sold_out_persists_sold_out(tmp_path):
    bands = online_data(tmp_path, sale=channel_sale(OTHER))
    run(bands, D, write=True, fetcher=Fetcher({WOUTICK: "woutick_sold_out", OTHER: "woutick_sold_out"}), pause=0)
    assert written(bands)["status"] == "sold_out"


def test_run_403_in_a_channel_does_not_count_as_sold_out_nor_available(tmp_path):
    bands = online_data(tmp_path, sale=channel_sale(OTHER))
    run(bands, D, write=True, fetcher=Fetcher({WOUTICK: "woutick_sold_out", OTHER: (None, "")}), pause=0)
    assert written(bands)["status"] == "sold_out"


def test_run_one_request_per_url(tmp_path):
    bands = online_data(tmp_path, sale=channel_sale(WOUTICK, OTHER, OTHER, "http://insecure.example/x"))
    fetcher = Fetcher({WOUTICK: "woutick", OTHER: "woutick"})
    run(bands, D, fetcher=fetcher, pause=0)
    assert sorted(fetcher.calls) == sorted([WOUTICK, OTHER])


def test_run_skips_a_url_already_checked_today(tmp_path):
    check = {"state": "ok", "availability": "on_sale", "checked_on": D.isoformat(), "source": WOUTICK}
    bands = online_data(tmp_path, ticket_check=check)
    fetcher = Fetcher({WOUTICK: "woutick"})
    assert run(bands, D, fetcher=fetcher, pause=0) == [] and fetcher.calls == []


def test_run_reports_on_sale_mismatch_and_proposes_new(tmp_path):
    sale = {"source": "https://example.org/s", "checked_on": "2026-12-01", "on_sale_at": "2027-01-11T10:00"}
    bands = online_data(tmp_path, sale=sale)
    results = run(bands, D, write=True, fetcher=Fetcher({WOUTICK: "woutick_preorder_validfrom"}), pause=0)
    report = build_report(results)
    assert report["on_sale_mismatch"] == [{"band": "s", "date": "2027-03-13", "found": "2027-01-10T10:00", "existing": "2027-01-11T10:00"}]
    assert "on_sale_mismatch" in render_text(report)
    assert written(bands)["sale"] == sale
    bands2 = online_data(tmp_path / "b")
    run(bands2, D, write=True, fetcher=Fetcher({WOUTICK: "woutick_preorder_validfrom"}), pause=0)
    assert written(bands2)["sale"]["on_sale_at"] == "2027-01-10T10:00"


def hot(**kw):
    return {"date": "2027-03-13", **kw}


def test_is_hot_cases():
    sale = lambda **k: {"sale": {"source": "https://x.example", "checked_on": "2026-12-01", **k}}
    assert is_hot(hot(**sale(on_sale_at="2026-12-07T10:00")), D)
    assert not is_hot(hot(**sale(on_sale_at="2026-12-08T10:00")), D)
    assert is_hot(hot(**sale(presales=[{"starts_at": "2026-12-06T10:00"}])), D)
    assert is_hot(hot(**sale(presales=[{"starts_at": "2027-02-06T10:00", "registration_ends_at": "2026-12-05T10:00"}])), D)
    assert is_hot(hot(ticket_check={"state": "ok", "availability": "limited"}), D)
    assert not is_hot(hot(ticket_check={"state": "ok", "availability": "on_sale"}), D)
    assert is_hot({"date": "2026-12-18", "status": "sold_out"}, D)
    assert not is_hot({"date": "2026-12-19", "status": "sold_out"}, D)
    assert not is_hot(hot(), D)


def test_only_hot_filters_before_requesting(tmp_path):
    bands = online_data(tmp_path)
    fetcher = Fetcher({WOUTICK: "woutick"})
    assert run(bands, D, fetcher=fetcher, pause=0, only_hot=True) == [] and fetcher.calls == []
    bands2 = online_data(tmp_path / "b", ticket_check={"state": "ok", "availability": "limited", "checked_on": "2026-12-03", "source": WOUTICK})
    assert len(run(bands2, D, fetcher=fetcher, pause=0, only_hot=True)) == 1


def test_cli_accepts_only_hot(tmp_path, capsys):
    bands, pages = make_data(tmp_path)
    assert run_cli(tmp_path, "--only-hot", bands=bands, pages=pages) == 0
    assert "Concerts checked: 0" in capsys.readouterr().out
