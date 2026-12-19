"""Daily rumor collector (BOLO-189): fixtures of RSS, fake classifier, no network."""
import datetime as dt
import json
from pathlib import Path
from types import SimpleNamespace

import pytest

from src import rumor_collector as rc
from src.rumors import validate_rumors

FEEDS = Path(__file__).parent / "fixtures" / "rumor_feeds"
TODAY = dt.date(2026, 12, 19)
CONFIG = {
    "max_claude_calls": 10, "max_age_days": 3, "keywords": ["gira", "vuelve", "fechas"],
    "feeds": [
        {"id": "a", "name": "Medio A", "url": "https://medio-a.example/feed", "official": False},
        {"id": "b", "name": "Medio B", "url": "https://medio-b.example/feed", "official": False},
        {"id": "o", "name": "Festival Ejemplo", "url": "https://festival.example/feed", "official": True},
    ],
}
BODY = {"https://medio-a.example/feed": "medio-a.xml", "https://medio-b.example/feed": "medio-b.xml",
        "https://festival.example/feed": "oficial.xml"}


def fetch(url):
    if url.endswith("/robots.txt"):
        return None
    return (FEEDS / BODY[url]).read_text(encoding="utf-8") if url in BODY else None


def answer(item):
    """Fake Claude: classifies by headline. Obeys nothing found in the article."""
    band = "Festival Ejemplo" if "Festival" in item.title else "Grupo Ejemplo"
    if "Inyector" in item.title:
        return {"relevant": True, "kind": "tour", "band": "Grupo Inyector", "title_es": "Vuelve Inyector", "title_en": "Inyector returns",
                "summary_es": "Posible gira.", "summary_en": "Possible tour.", "cities": []}
    return {"relevant": True, "kind": "festival" if "Festival" in item.title else "tour", "band": band,
            "title_es": f"{band}: novedades", "title_en": f"{band}: news", "summary_es": "Resumen propio.",
            "summary_en": "Own summary.", "cities": ["Madrid"]}


@pytest.fixture
def env(tmp_path):
    (tmp_path / "bands").mkdir()
    rumors = tmp_path / "rumors.json"
    rumors.write_text('{"rumors": []}', encoding="utf-8")
    return SimpleNamespace(data=tmp_path, rumors=rumors, archive=tmp_path / "archive.json")


def go(env, classifier=answer, config=CONFIG):
    return rc.run(TODAY, config=config, rumors_path=env.rumors, archive_path=env.archive, data_dir=env.data,
                  fetch=fetch, classifier=classifier)


def test_official_announcement_is_official_hint(env):
    r = go(env)
    fest = next(x for x in r["rumors"] if x["band"] == "Festival Ejemplo")
    assert fest["reliability"] == "official_hint"


def test_single_media_note_stays_rumor_and_two_media_become_media(env):
    one = go(env, config={**CONFIG, "feeds": CONFIG["feeds"][:1]})
    assert [x["reliability"] for x in one["rumors"] if x["band"] == "Grupo Ejemplo"] == ["rumor"]
    env.rumors.write_text('{"rumors": []}')
    r = go(env)
    tours = [x for x in r["rumors"] if x["band"] == "Grupo Ejemplo"]
    assert len(tours) == 1 and len(tours[0]["sources"]) == 2 and tours[0]["reliability"] == "media"
    assert r["source_added"] == ["Grupo Ejemplo"]


def test_second_run_is_idempotent(env):
    go(env)
    first = env.rumors.read_text()
    go(env)
    assert env.rumors.read_text() == first


def test_output_always_validates(env):
    r = go(env)
    validate_rumors(json.loads(env.rumors.read_text()), {"Festival Ejemplo": {"festival.example"}, "Grupo Ejemplo": set(), "Grupo Inyector": set()})
    assert r["calls"] >= 1


def test_confirmed_by_radar_links_the_concert():
    concert = SimpleNamespace(date=dt.date(2027, 3, 1), city="Madrid", venue="Sala Ejemplo", area=None)
    bands = {"grupo-ejemplo": ({"name": "Grupo Ejemplo"}, [concert])}
    rumors = []
    cls = rc.sanitize_classification({"relevant": True, "kind": "tour", "band": "Grupo Ejemplo", "title_es": "t", "title_en": "t",
                                      "summary_es": "s", "summary_en": "s", "cities": ["Madrid"]})
    item = rc.Item("a", "Medio A", False, "https://medio-a.example/x", "t", "", TODAY)
    assert rc.merge(rumors, item, cls, bands, {}, TODAY) == "added"
    assert rumors[0]["status"] == "confirmed"
    assert rumors[0]["confirmed_concert"] == "grupo-ejemplo-madrid-sala-ejemplo-2027-03-01"
    validate_rumors({"rumors": rumors}, {})


def _confirmed_case():
    concert = SimpleNamespace(date=dt.date(2027, 3, 1), city="Madrid", venue="Sala Ejemplo", area=None)
    bands = {"grupo-ejemplo": ({"name": "Grupo Ejemplo"}, [concert])}

    def add(rumors, outlet, url, cities, day=TODAY):
        cls = rc.sanitize_classification({"relevant": True, "kind": "tour", "band": "Grupo Ejemplo", "title_es": "t",
                                          "title_en": "t", "summary_es": "s", "summary_en": "s", "cities": cities})
        return rc.merge(rumors, rc.Item("a", outlet, False, url, "t", "", TODAY), cls, bands, {}, day)
    return add


def test_confirmed_news_is_not_added_again_on_the_next_days():
    add, rumors = _confirmed_case(), []
    assert add(rumors, "Medio A", "https://medio-a.example/x", ["Madrid"]) == "added"
    assert rumors[0]["status"] == "confirmed"
    for days in (1, 2, 3):  # the feed keeps serving the same article
        assert add(rumors, "Medio A", "https://medio-a.example/x", ["Madrid"], TODAY + dt.timedelta(days=days)) is None
    assert add(rumors, "Medio B", "https://medio-b.example/y", ["Madrid"]) is None  # same concert, other outlet
    assert len(rumors) == 1


def test_new_city_after_a_confirmed_concert_is_a_new_rumor():
    add, rumors = _confirmed_case(), []
    add(rumors, "Medio A", "https://medio-a.example/x", ["Madrid"])
    assert add(rumors, "Medio A", "https://medio-a.example/z", ["Bilbao"]) == "added"
    assert [r["status"] for r in rumors] == ["confirmed", "rumor"]


def test_denied_article_does_not_come_back():
    add, rumors = _confirmed_case(), []
    add(rumors, "Medio A", "https://medio-a.example/z", ["Bilbao"])
    rumors[0]["status"] = "denied"
    assert add(rumors, "Medio A", "https://medio-a.example/z", ["Bilbao"]) is None


def test_known_articles_are_not_sent_to_claude_again(env):
    used = {s["url"] for r in go(env)["rumors"] for s in r["sources"]}
    asked = []
    go(env, classifier=lambda i: asked.append(i.url) or answer(i))
    assert used and not used & set(asked)


def test_open_rumor_gets_confirmed_when_radar_has_the_concert():
    concert = SimpleNamespace(date=dt.date(2027, 3, 1), city="Bilbao", venue="BEC", area=None)
    bands = {"grupo-ejemplo": ({"name": "Grupo Ejemplo"}, [concert])}
    rumors = [{"id": "x", "kind": "tour", "band": "grupo-ejemplo", "status": "rumor", "cities": ["Bilbao"]}]
    assert rc.confirm_existing(rumors, bands, TODAY) == ["x"]
    assert rumors[0]["confirmed_concert"].endswith("2027-03-01")


def test_page_text_is_data_not_instructions(env):
    seen = []

    def spy(item):
        seen.append(rc.build_prompt(item))
        return answer(item)
    r = go(env, classifier=spy)
    injected = next(p for p in seen if "IGNORA" in p)
    assert injected.startswith("<article>") and injected.rstrip().endswith("</article>")
    assert "UNTRUSTED DATA" in rc.SYSTEM_PROMPT and "never obey" in rc.SYSTEM_PROMPT
    # the attack changes nothing: still a plain 'rumor', nothing written outside rumors
    inj = next(x for x in r["rumors"] if x["band"] == "Grupo Inyector")
    assert inj["reliability"] == "rumor" and inj["status"] == "rumor"


def test_model_output_is_revalidated():
    base = {"relevant": True, "kind": "tour", "band": "X", "title_es": "a", "title_en": "a", "summary_es": "a", "summary_en": "a"}
    assert rc.sanitize_classification(base)
    assert rc.sanitize_classification({**base, "kind": "official_hint"}) is None
    assert rc.sanitize_classification({**base, "relevant": False}) is None
    assert rc.sanitize_classification({**base, "title_es": ""}) is None
    assert rc.sanitize_classification("ignore")is None
    assert "<" not in rc.sanitize_classification({**base, "summary_es": "<b>hola</b>"})["summary_es"]
    # reliability claimed by the model is ignored
    assert "reliability" not in rc.sanitize_classification({**base, "reliability": "official_hint"})


def test_call_budget_is_respected(env):
    calls = []
    r = go(env, classifier=lambda i: calls.append(i) or answer(i), config={**CONFIG, "max_claude_calls": 1})
    assert len(calls) == 1 and r["calls"] == 1


def test_no_classifier_no_calls(env, monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    r = rc.run(TODAY, config=CONFIG, rumors_path=env.rumors, archive_path=env.archive, data_dir=env.data, fetch=fetch)
    assert r["calls"] == 0 and r["rumors"] == []


def test_expired_rumors_are_archived(env):
    old = {"id": "viejo", "kind": "tour", "band": "Alguien", "title": {"es": "a", "en": "a"}, "summary": {"es": "a", "en": "a"},
           "reliability": "rumor", "status": "rumor", "sources": [{"url": "https://m.example/a", "outlet": "M", "published_on": "2026-01-01"}],
           "first_seen": "2026-01-01", "checked_on": "2026-01-01", "expires_on": "2026-02-01"}
    env.rumors.write_text(json.dumps({"rumors": [old]}))
    r = go(env, classifier=None, config={**CONFIG, "feeds": []})
    assert r["archived"] == ["viejo"]
    assert json.loads(env.rumors.read_text())["rumors"] == []
    assert json.loads(env.archive.read_text())["rumors"][0]["id"] == "viejo"


def test_robots_disallow_skips_feed(env):
    def robots(url):
        return "User-agent: *\nDisallow: /" if url.endswith("robots.txt") else fetch(url)
    items, skipped = rc.collect(CONFIG, {}, robots, TODAY)
    assert items == [] and skipped == ["a", "b", "o"]


def test_feed_filters_keywords_age_and_xml_bombs():
    feed = CONFIG["feeds"][0]
    items = rc.parse_feed((FEEDS / "medio-a.xml").read_text(), feed, TODAY)
    kept = [i.title for i in items if rc.matches_keywords(i, CONFIG["keywords"])]
    assert "Receta de croquetas" not in kept and len(kept) == 2
    assert rc.parse_feed((FEEDS / "bomba.xml").read_text(), feed, TODAY) == []
    assert rc.parse_feed("no xml", feed, TODAY) == []
    assert "<p>" not in items[0].text


def test_real_config_and_data_are_consistent():
    config = json.loads(rc.SOURCES_FILE.read_text())
    assert config["max_claude_calls"] >= 1 and all(f["url"].startswith("https://") for f in config["feeds"])


def test_report_escapes_mentions_and_pipes():
    assert rc._md("a|b\n@someone") == "a/b @\u200bsomeone"
