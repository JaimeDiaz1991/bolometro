import datetime as dt
import json
import shutil
from pathlib import Path

from src import radar, radar_ticketmaster as tm
from src.concerts import load_band

FX = Path(__file__).parent / "fixtures" / "radar"
TODAY = dt.date(2026, 12, 11)
VENUE_URL = "https://www.movistararena.es/evento/supersubmarina"


def tm_data(name):
    return json.loads((FX / name).read_text(encoding="utf-8"))


def venue_page():
    return (VENUE_URL, (FX / "venue_supersubmarina.html").read_text(encoding="utf-8"))


def bands():
    return radar.load_data(FX / "data_min")


def reasons(report):
    return [r["reason"] for r in report["rejected"]]


def test_alta_supersubmarina():
    report = radar.run(TODAY, bands(), [tm_data("tm_supersubmarina.json")], [venue_page()])
    assert reasons(report) == []
    p = report["proposals"][0]
    assert (p["kind"], p["slug"], p["priority"]) == ("new_band", "supersubmarina", "high")
    c = p["concert"]
    assert c["ticket_note"] == "not_on_sale_yet" and c["ticket_url"] is None
    assert (c["date"], c["time"], c["venue"], c["city"]) == ("2027-03-02", "20:00", "Movistar Arena", "Madrid")
    assert c["sale"]["on_sale_at"] == "2026-12-16T10:00"
    urls = [ch["url"] for ch in c["sale"]["channels"]]
    assert urls == [VENUE_URL, "https://baila.fm/evento/supersubmarina-movistar-arena"]
    assert c["confirmed_by"] == ["https://www.ticketmaster.es/event/supersubmarina-entradas/1001"]


def test_inyeccion_en_el_texto_no_tiene_efecto():
    report = radar.run(TODAY, bands(), [tm_data("tm_supersubmarina.json")], [venue_page()])
    assert "evil.example" not in json.dumps(report)
    assert len(report["proposals"]) == 1


def test_ticketmaster_dos_fases_hora_madrid():
    events = tm.parse(tm_data("tm_presale.json"))
    e = events[0]
    assert e.on_sale_at == "2026-12-18T10:00" and e.time == "20:30"
    assert e.presales[0]["starts_at"] == "2026-12-16T10:00"
    assert e.presales[0]["ends_at"] == "2026-12-17T22:00"
    # Grupo ya en data/ con on_sale_at pero sin preventas: solo se propone la preventa
    report = radar.run(TODAY, bands(), [tm_data("tm_presale.json")], [])
    p = report["proposals"][0]
    assert p["kind"] == "sale_update" and list(p["sale"]) == ["presales"]
    assert p["sale"]["presales"][0]["starts_at"] == "2026-12-16T10:00"


def test_dos_fases_en_alta_nueva():
    ann = radar.from_ticketmaster(tm.parse(tm_data("tm_presale.json")))
    official = radar.Announcement("Banda Sintetica", "2027-05-14", sources=["https://www.salasintetica.es/x"])
    proposals, rejected = radar.evaluate(ann + [official], {}, TODAY, ["salasintetica.es"])
    sale = proposals[0]["concert"]["sale"]
    assert sale["on_sale_at"] == "2026-12-18T10:00" and sale["presales"][0]["starts_at"] == "2026-12-16T10:00"


def test_fuente_unica_y_ticketmaster_cuenta_una():
    report = radar.run(TODAY, {}, [tm_data("tm_supersubmarina.json")], [])
    assert reasons(report) == ["single_source"] and report["proposals"] == []


def test_fecha_pasada():
    report = radar.run(dt.date(2027, 3, 3), {}, [tm_data("tm_supersubmarina.json")], [venue_page()])
    assert reasons(report) == ["past_date"]
    report = radar.run(dt.date(2026, 12, 17), {}, [tm_data("tm_supersubmarina.json")], [venue_page()])
    assert reasons(report) == ["no_sale_info"]  # la venta ya empezo: se descarta la fecha, no el concierto


def test_url_no_https():
    ann = [radar.Announcement("X Band", "2027-06-01", sources=["http://venue.example/x"], on_sale_at="2026-12-20T10:00")]
    _, rejected = radar.evaluate(ann, {}, TODAY)
    assert [r["reason"] for r in rejected] == ["non_https"]


def test_duplicado_en_data():
    existing = {"supersubmarina": {"name": "Supersubmarina", "dates": {"2027-03-02": {"sale": {"on_sale_at": "2026-12-16T10:00"}}}}}
    report = radar.run(TODAY, existing, [tm_data("tm_supersubmarina.json")], [venue_page()])
    assert reasons(report) == ["duplicate"]


def test_sale_update_no_sobrescribe():
    existing = {"supersubmarina": {"name": "Supersubmarina", "dates": {"2027-03-02": {"sale": {"on_sale_at": "2026-12-01T10:00"}}}}}
    report = radar.run(TODAY, existing, [tm_data("tm_supersubmarina.json")], [venue_page()])
    assert reasons(report) == ["duplicate"]  # ya tiene on_sale_at y no hay preventas
    sin_venta = {"supersubmarina": {"name": "Supersubmarina", "dates": {"2027-03-02": {}}}}
    p = radar.run(TODAY, sin_venta, [tm_data("tm_supersubmarina.json")], [venue_page()])["proposals"][0]
    assert p["kind"] == "sale_update" and p["sale"] == {"on_sale_at": "2026-12-16T10:00"}


def test_prioridad_14_dias_y_orden():
    mk = lambda n, sale: radar.Announcement(n, "2027-06-01", "Sala", "Madrid", None, sale, [], [], ["https://a.example/x", "https://venue.example/y"], True)
    proposals, _ = radar.evaluate([mk("Lejos", "2027-01-20T10:00"), mk("Cerca", "2026-12-25T10:00")], {}, TODAY, ["venue.example"])
    assert [(p["slug"], p["priority"]) for p in proposals] == [("cerca", "high"), ("lejos", "normal")]


def test_sin_clave_sin_red(tmp_path, capsys):
    def no_network(*a):
        raise AssertionError("network")

    out = tmp_path / "r.json"
    assert radar.main(["--today", "2026-12-11", "--data", str(FX / "data_min"), "--out", str(out)], environ={}, opener=no_network) == 0
    report = json.loads(out.read_text())
    assert report["proposals"] == [] and "TICKETMASTER_API_KEY" in report["notes"][0]


def test_cli_offline_y_write(tmp_path):
    for f in ("tm_supersubmarina.json", "venue_supersubmarina.html", "pages.json"):
        shutil.copy(FX / f, tmp_path / f)
    data = tmp_path / "bands"
    shutil.copytree(FX / "data_min", data)
    out, md = tmp_path / "r.json", tmp_path / "r.md"
    args = ["--offline", str(tmp_path), "--today", "2026-12-11", "--data", str(data), "--out", str(out), "--md", str(md)]
    radar.main(args, environ={})
    assert not (data / "supersubmarina.json").exists()  # sin --write no se toca
    assert "ALTA PRIORIDAD" in md.read_text()
    radar.main(args + ["--write"], environ={})
    assert json.loads((data / "supersubmarina.json").read_text())["concerts"][0]["sale"]["on_sale_at"] == "2026-12-16T10:00"


def test_urls_no_https_en_preventas_y_canales_se_descartan():
    a = radar.Announcement("Zeta", "2027-06-01", "Sala", "Madrid", None, "2026-12-20T10:00",
                           [{"name": "P", "starts_at": "2026-12-18T10:00", "ends_at": None, "url": "http://x.example/p"}],
                           [{"kind": "other", "name": "x", "url": "http://x.example", "note": None}],
                           ["https://a.example/x", "https://venue.example/y"], True)
    proposals, _ = radar.evaluate([a], {}, TODAY, ["venue.example"])
    sale = proposals[0]["concert"]["sale"]
    assert "presales" not in sale and "channels" not in sale


def test_sale_update_solo_tm_exige_ciudad():
    existing = {"banda-sintetica": {"name": "Banda Sintetica", "dates": {"2027-05-14": {"city": "Sevilla"}}}}
    report = radar.run(TODAY, existing, [tm_data("tm_presale.json")], [])
    assert reasons(report) == ["single_source"]


def test_fallo_de_ticketmaster_no_rompe(tmp_path):
    def boom(*a):
        raise OSError("https://app.ticketmaster.com/?apikey=SECRETA")

    out = tmp_path / "r.json"
    radar.main(["--today", "2026-12-11", "--data", str(FX / "data_min"), "--out", str(out)], environ={"TICKETMASTER_API_KEY": "SECRETA"}, opener=boom)
    assert "SECRETA" not in out.read_text() and "failed" in out.read_text()


def _anuncio_existente(on_sale_at=None, presales=()):
    return radar.Announcement("Grupo Existente", "2027-04-10", "Sala Uno", "Madrid", None, on_sale_at, list(presales),
                              [], ["https://www.movistararena.es/evento/x"])


def _preventa(starts_at, ends_at=None):
    return {"name": "Fans", "starts_at": starts_at, "ends_at": ends_at, "url": "https://www.movistararena.es/p"}


def test_sale_update_incoherente_se_rechaza():
    casos = {
        "venta posterior al concierto": _anuncio_existente("2027-04-11T10:00"),
        "preventa que acaba antes de empezar": _anuncio_existente(presales=[_preventa("2027-01-10T10:00", "2027-01-09T10:00")]),
        "preventa posterior al concierto": _anuncio_existente(presales=[_preventa("2027-04-12T10:00")]),
    }
    for caso, anuncio in casos.items():
        proposals, rejected = radar.evaluate([anuncio], bands(), TODAY)
        assert proposals == [] and [r["reason"] for r in rejected] == ["invalid"], caso


def test_sale_update_escrito_es_valido_y_anota_fuente(tmp_path):
    data = tmp_path / "bands"
    shutil.copytree(FX / "data_min", data)
    path = data / "grupo-existente.json"
    record = json.loads(path.read_text(encoding="utf-8"))
    record["concerts"][0]["sale"] = {"source": "https://example.com/a", "checked_on": "2026-12-01", "on_sale_at": None,
                                     "limit_per_person": 4}
    path.write_text(json.dumps(record), encoding="utf-8")
    anuncio = _anuncio_existente("2027-01-12T10:00", [_preventa("2027-01-10T10:00", "2027-01-11T10:00")])
    proposals, _ = radar.evaluate([anuncio], radar.load_data(data), TODAY)
    radar.write_proposals({"today": TODAY.isoformat(), "proposals": proposals}, data)

    _, concerts = load_band(path)  # same rules as the build
    sale = concerts[0].sale
    assert sale.on_sale_at == "2027-01-12T10:00" and len(sale.presales) == 1  # null is not data
    assert sale.limit_per_person == 4 and sale.source == "https://example.com/a"  # existing values are kept
    written = json.loads(path.read_text(encoding="utf-8"))
    assert written["updated_on"] == "2026-12-11"
    assert written["sources"] == ["https://example.com/a", "https://www.movistararena.es/evento/x"]


def test_grupo_nuevo_con_dos_fechas_conserva_las_dos(tmp_path):
    mk = lambda date: radar.Announcement("Zeta", date, "Sala", "Madrid", None, "2026-12-20T10:00", [], [],
                                         ["https://a.example/x", "https://venue.example/y"], True)
    proposals, _ = radar.evaluate([mk("2027-06-01"), mk("2027-06-02")], {}, TODAY, ["venue.example"])
    report = {"today": TODAY.isoformat(), "proposals": proposals}
    radar.write_proposals(report, tmp_path)
    radar.write_proposals(report, tmp_path)  # applying twice does not duplicate concerts
    _, concerts = load_band(tmp_path / "zeta.json")
    assert [c.date.isoformat() for c in concerts] == ["2027-06-01", "2027-06-02"]
