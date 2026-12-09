"""src/changes.py: diff between two versions of a band and application to history (BOLO-75)."""
import copy
import datetime as dt
import json
import shutil
import subprocess
from pathlib import Path

import pytest

from src import changes
from src.changes import apply_changes, diff_band
from src.concerts import load_concerts

FIXTURES = Path(__file__).parent / "fixtures" / "changes"
TODAY = dt.date(2026, 12, 4)


def concert(date="2027-02-01", city="Madrid", venue="Sala Uno", **kw):
    base = {"date": date, "time": "21:00", "city": city, "venue": venue, "ticket_url": "https://t.example/a",
            "source": "https://example.org/a", "checked_on": "2026-11-01"}
    base.update(kw)
    return base


def band(*concerts):
    return {"slug": "alpha", "concerts": list(concerts)}


def summary(result):
    return [(c.kind, c.field, c.from_value, c.to) for c in result]


def test_no_changes():
    assert diff_band(band(concert()), band(concert())) == []


def test_status_change():
    result = diff_band(band(concert()), band(concert(status="sold_out")))
    assert summary(result) == [("changed", "status", None, "sold_out")]
    assert result[0].index == 0 and result[0].date == "2027-02-01"


def test_empty_status_equals_missing():
    assert diff_band(band(concert(status="")), band(concert())) == []


def test_venue_change_same_day_and_city():
    result = diff_band(band(concert(venue="Sala Vieja")), band(concert(venue="Sala Nueva", status="venue_changed", previous_venue="Sala Vieja")))
    assert ("changed", "venue", "Sala Vieja", "Sala Nueva") in summary(result)
    assert ("changed", "status", None, "venue_changed") in summary(result)


def test_time_and_ticket_url_changes():
    result = diff_band(band(concert(time=None)), band(concert(time="20:30", ticket_url="https://t.example/b")))
    assert summary(result) == [("changed", "time", None, "20:30"), ("changed", "ticket_url", "https://t.example/a", "https://t.example/b")]


def test_new_date_same_city_and_venue_is_a_date_change_not_add_and_remove():
    result = diff_band(band(concert("2027-04-10")), band(concert("2027-04-11")))
    assert summary(result) == [("changed", "date", "2027-04-10", "2027-04-11")]
    assert result[0].index == 0


def test_added_and_removed_concerts():
    result = diff_band(band(concert("2027-02-01"), concert("2027-03-01", city="Bilbao")), band(concert("2027-02-01"), concert("2027-05-01", city="Valencia")))
    assert sorted((c.kind, c.city) for c in result) == [("added", "Valencia"), ("removed", "Bilbao")]


def test_ambiguous_case_is_reported_and_not_paired():
    old = band(concert("2027-02-01", venue="A"), concert("2027-02-08", venue="B"))
    new = band(concert("2027-03-01", venue="C"))
    result = diff_band(old, new)
    assert [c.kind for c in result] == ["ambiguous"]
    assert result[0].index is None


def test_same_city_different_venue_and_date_is_ambiguous():
    result = diff_band(band(concert("2027-02-01", venue="A")), band(concert("2027-03-01", venue="B")))
    assert [c.kind for c in result] == ["ambiguous"]


def test_two_concerts_same_city_and_day_are_matched_by_venue():
    old = band(concert(venue="A"), concert(venue="B", time="18:00"))
    new = band(concert(venue="B", time="19:00"), concert(venue="A"))
    assert summary(diff_band(old, new)) == [("changed", "time", "18:00", "19:00")]


def test_diff_does_not_mutate_inputs():
    old, new = band(concert()), band(concert(status="cancelled"))
    before = copy.deepcopy((old, new))
    diff_band(old, new)
    assert (old, new) == before


# --- apply_changes ---

def test_apply_adds_history_with_today():
    new = band(concert(status="sold_out"))
    out = apply_changes(new, diff_band(band(concert()), new), TODAY)
    assert out["concerts"][0]["history"] == [{"on": "2026-12-04", "change": "status", "from": None, "to": "sold_out"}]
    assert "history" not in new["concerts"][0]  # pure


def test_apply_is_idempotent():
    old, new = band(concert()), band(concert(status="sold_out"))
    once = apply_changes(new, diff_band(old, new), TODAY)
    twice = apply_changes(once, diff_band(old, once), TODAY + dt.timedelta(days=1))
    assert twice == once


def test_apply_limits_history_to_10_most_recent_first():
    old_entries = [{"on": f"2026-11-{day:02d}", "change": "time", "from": "20:00", "to": "21:00"} for day in range(10, 0, -1)]
    new = band(concert(status="cancelled", history=old_entries))
    out = apply_changes(new, diff_band(band(concert()), new), TODAY)
    history = out["concerts"][0]["history"]
    assert len(history) == 10
    assert history[0]["to"] == "cancelled" and history[-1]["on"] == "2026-11-02"


def test_apply_skips_added_removed_and_ambiguous():
    old = band(concert("2027-02-01", venue="A"), concert("2027-02-08", venue="B"), concert("2027-09-01", city="Cadiz"))
    new = band(concert("2027-03-01", venue="C"), concert("2027-10-01", city="Leon"))
    out = apply_changes(new, diff_band(old, new), TODAY)
    assert out["concerts"][1].pop("announced_on") == "2026-12-04"  # only the added one gets announced_on
    assert out == new


def test_long_values_are_shortened_to_valid_history():
    new = band(concert(ticket_url="https://t.example/" + "x" * 300))
    out = apply_changes(new, diff_band(band(concert()), new), TODAY)
    entry = out["concerts"][0]["history"][0]
    assert len(entry["to"]) <= 100 and "<" not in entry["to"]


# --- CLI ---

@pytest.fixture
def workdir(tmp_path):
    shutil.copytree(FIXTURES / "base", tmp_path / "base")
    shutil.copytree(FIXTURES / "current", tmp_path / "current")
    return tmp_path


def run_cli(workdir, *extra, capsys=None):
    return changes.main(["--base", str(workdir / "base"), "--data-dir", str(workdir / "current"), "--today", "2026-12-04", *extra])


def test_cli_report_does_not_touch_files(workdir, capsys):
    before = {p.name: p.read_text() for p in (workdir / "current").glob("*.json")}
    assert run_cli(workdir) == 0
    out = capsys.readouterr().out
    assert "alpha" in out and "sold_out" in out and "beta" in out and "Valencia" in out
    assert "gamma" not in out
    assert {p.name: p.read_text() for p in (workdir / "current").glob("*.json")} == before


def test_cli_apply_writes_valid_history_and_is_idempotent(workdir):
    run_cli(workdir, "--apply")
    alpha = workdir / "current" / "alpha.json"
    _, concerts = load_concerts(alpha)  # still valid for the Python validator
    assert [h.change for h in concerts[0].history] == ["status"]
    assert {h.change for h in concerts[1].history} == {"venue", "status"}
    beta = json.loads((workdir / "current" / "beta.json").read_text())
    assert beta["concerts"][0]["history"][0]["change"] in ("date", "ticket_url")
    snapshot = {p.name: p.read_text() for p in (workdir / "current").glob("*.json")}
    run_cli(workdir, "--apply")
    assert {p.name: p.read_text() for p in (workdir / "current").glob("*.json")} == snapshot
    assert (workdir / "current" / "gamma.json").read_text() == (FIXTURES / "current" / "gamma.json").read_text()


def test_cli_base_as_git_ref(tmp_path):
    repo = tmp_path / "repo"
    (repo / "data" / "bands").mkdir(parents=True)
    git = lambda *a: subprocess.run(["git", "-C", str(repo), "-c", "user.name=t", "-c", "user.email=t@example.org", *a], check=True, capture_output=True)
    git("init", "-q")
    for f in (FIXTURES / "base").glob("*.json"):
        shutil.copy(f, repo / "data" / "bands" / f.name)
    git("add", "."); git("commit", "-qm", "base")
    for f in (FIXTURES / "current").glob("*.json"):
        shutil.copy(f, repo / "data" / "bands" / f.name)
    result = changes.compute(str(repo / "data" / "bands"), "HEAD", repo_root=repo)
    assert {c.slug for c in result} == {"alpha", "beta"}


def test_cli_unknown_base_fails(workdir, capsys):
    with pytest.raises(SystemExit):
        changes.main(["--base", "no-existe-ref-xyz", "--data-dir", str(workdir / "current"), "--today", "2026-12-04"])


# --- BOLO-144: venta (on_sale, presale, channel) y announced_on ---

def _sale(**kw):
    base = {"on_sale_at": "2026-12-12T10:00", "presales": [], "channels": [], "source": "https://x.example/v", "checked_on": "2026-12-01"}
    base.update(kw)
    return base


def test_on_sale_change_detected():
    result = diff_band(band(concert(sale=_sale())), band(concert(sale=_sale(on_sale_at="2026-12-14T10:00"))))
    assert summary(result) == [("changed", "on_sale", "2026-12-12T10:00", "2026-12-14T10:00")]


def test_on_sale_set_and_removed():
    assert summary(diff_band(band(concert()), band(concert(sale=_sale())))) == [("changed", "on_sale", None, "2026-12-12T10:00")]
    assert summary(diff_band(band(concert(sale=_sale())), band(concert()))) == [("changed", "on_sale", "2026-12-12T10:00", None)]


def test_other_sale_fields_do_not_count():
    assert diff_band(band(concert(sale=_sale())), band(concert(sale=_sale(checked_on="2026-12-09", limit_per_person=4)))) == []


def test_presale_and_channel_added_and_removed():
    pre = {"name": "Fan club", "kind": "fan_club", "starts_at": "2026-12-10T10:00", "url": "https://x.example/p"}
    chan = {"kind": "ticketer", "name": "Ticketera", "url": None}
    old = band(concert(sale=_sale(presales=[pre])))
    new = band(concert(sale=_sale(channels=[chan])))
    assert summary(diff_band(old, new)) == [("changed", "presale", "Fan club", None), ("changed", "channel", None, "Ticketera")]


def test_apply_records_sale_changes_in_history():
    old = band(concert())
    new = band(concert(sale=_sale()))
    found = diff_band(old, new)
    out = apply_changes(new, found, TODAY)
    assert out["concerts"][0]["history"] == [{"on": "2026-12-04", "change": "on_sale", "from": None, "to": "2026-12-12T10:00"}]
    # valida contra el cargador (sale inclusive)
    assert apply_changes(out, found, TODAY) == out


def test_apply_sets_announced_on_for_added_concerts():
    old = band(concert())
    new = band(concert(), concert(date="2027-05-01", city="Bilbao"))
    out = apply_changes(new, diff_band(old, new), TODAY)
    assert out["concerts"][1]["announced_on"] == "2026-12-04"
    assert "announced_on" not in out["concerts"][0]
    # no pisa un valor existente
    new["concerts"][1]["announced_on"] = "2026-11-01"
    assert apply_changes(new, diff_band(old, new), TODAY)["concerts"][1]["announced_on"] == "2026-11-01"
