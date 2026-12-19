"""Rumors (BOLO-188): format and reliability rules, with synthetic fixtures."""
import copy
import datetime as dt
import json
from pathlib import Path

import pytest

from src.rumors import DEFAULT_RUMORS_FILE, effective_status, load_rumors, validate_rumors

FIX = Path(__file__).parent / "fixtures" / "rumors" / "examples.json"
HOSTS = {"grupo-ejemplo": {"grupo.example"}}


def doc():
    return json.loads(FIX.read_text(encoding="utf-8"))


def one(**kw):
    d = doc()
    r = copy.deepcopy(d["rumors"][1])
    r.update(kw)
    return {"rumors": [r]}


def test_fixtures_valid():
    rumors = load_rumors(FIX, HOSTS)
    assert [r.reliability for r in rumors] == ["official_hint", "media", "rumor"]
    assert rumors[0].expires_on == dt.date(2026, 12, 1) + dt.timedelta(days=60)


def test_real_data_valid():
    from src.concerts import load_bands
    from src.festivals import load_festivals
    from src.rumors import _host, official_hosts_of
    hosts = official_hosts_of(load_bands(), load_festivals())
    feeds = json.loads((DEFAULT_RUMORS_FILE.parent / "rumor-sources.json").read_text(encoding="utf-8"))["feeds"]
    extra = {_host(f["url"]) for f in feeds if f.get("official")}
    rumors = load_rumors(DEFAULT_RUMORS_FILE, {k: v | extra for k, v in hosts.items()})
    assert isinstance(rumors, list)


def test_rejects_no_source():
    with pytest.raises(ValueError, match="sources"):
        validate_rumors(one(sources=[]))


def test_rejects_non_https():
    src = [{"url": "http://medio-a.example/x", "outlet": "A", "published_on": "2026-11-20"}]
    with pytest.raises(ValueError, match="https"):
        validate_rumors(one(sources=src))


def test_rejects_tracking_and_affiliate():
    for url in ("https://medio-a.example/x?utm_source=a", "https://medio-a.example/x?affid=1",
                "https://www.awin1.com/cread.php?ued=https%3A%2F%2Fmedio-a.example%2Fx"):
        src = [{"url": url, "outlet": "A", "published_on": "2026-11-20"}]
        with pytest.raises(ValueError, match="tracking"):
            validate_rumors(one(sources=src))


def test_official_hint_needs_official_source():
    with pytest.raises(ValueError, match="official"):
        validate_rumors(one(reliability="official_hint"), HOSTS)
    d = doc()
    d["rumors"] = d["rumors"][:1]
    with pytest.raises(ValueError, match="official"):
        validate_rumors(d, {"grupo-ejemplo": {"otro.example"}})


def test_single_unofficial_source_is_rumor():
    d = one()
    d["rumors"][0]["sources"] = d["rumors"][0]["sources"][:1]
    with pytest.raises(ValueError, match="single"):
        validate_rumors(d)


def test_media_needs_a_media_source():
    d = one()
    with pytest.raises(ValueError, match="media"):
        validate_rumors(d, {"grupo-ejemplo": {"medio-a.example", "medio-b.example"}})


@pytest.mark.parametrize("field", ["title", "summary"])
def test_rejects_long_or_html_text(field):
    with pytest.raises(ValueError, match=field):
        validate_rumors(one(**{field: {"es": "x" * 201, "en": "ok"}}))
    with pytest.raises(ValueError, match=field):
        validate_rumors(one(**{field: {"es": "<b>x</b>", "en": "ok"}}))


def test_expired_is_computed_not_stored():
    with pytest.raises(ValueError, match="computed"):
        validate_rumors(one(status="expired"))
    r = validate_rumors(one())[0]
    assert effective_status(r, dt.date(2027, 2, 1)) == "rumor"
    assert effective_status(r, dt.date(2027, 2, 2)) == "expired"


def test_confirmed_needs_concert_and_only_then():
    with pytest.raises(ValueError, match="confirmed_concert"):
        validate_rumors(one(status="confirmed"))
    with pytest.raises(ValueError, match="confirmed_concert"):
        validate_rumors(one(confirmed_concert="algo-2027-01-01"))
    r = validate_rumors(one(status="confirmed", confirmed_concert="algo-2027-01-01"))[0]
    assert effective_status(r, dt.date(2030, 1, 1)) == "confirmed"


def test_rejects_bad_enums_and_duplicates():
    for k, v in (("kind", "x"), ("reliability", "x"), ("status", "x")):
        with pytest.raises(ValueError, match=k):
            validate_rumors(one(**{k: v}))
    d = doc()
    d["rumors"].append(d["rumors"][0])
    with pytest.raises(ValueError, match="duplicate"):
        validate_rumors(d, HOSTS)
