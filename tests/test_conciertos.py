"""Tests del modelo, la carga, el filtrado y el render de conciertos."""
import json
from datetime import date
from pathlib import Path

import pytest

from src.conciertos import (
    Concierto,
    cargar_conciertos,
    fecha_en_espanol,
    generar_listado_html,
    proximos,
)

RAIZ = Path(__file__).resolve().parent.parent
DATOS_REALES = RAIZ / "data" / "conciertos-itaca-band.json"
HOY = date(2026, 12, 2)


def concierto(fecha, hora=None, ciudad="Barcelona", recinto="Sala Apolo", url=None):
    return Concierto(
        fecha=fecha,
        ciudad=ciudad,
        recinto=recinto,
        url_entradas=url,
        fuente="https://ejemplo.org/agenda",
        comprobado_el=HOY,
        hora=hora,
    )


METADATOS = {
    "artista": "Itaca Band",
    "actualizado_el": "2026-12-02",
    "fuentes": ["https://ejemplo.org/agenda"],
}


# --- Filtrado y ordenación ---

def test_proximos_excluye_ayer_e_incluye_hoy_y_manana():
    ayer = concierto(date(2026, 12, 1))
    de_hoy = concierto(date(2026, 12, 2))
    manana = concierto(date(2026, 12, 3))
    assert proximos([ayer, de_hoy, manana], HOY) == [de_hoy, manana]


def test_proximos_ordena_ascendente():
    a = concierto(date(2027, 3, 1))
    b = concierto(date(2027, 1, 15))
    c = concierto(date(2027, 2, 10))
    assert proximos([a, b, c], HOY) == [b, c, a]


def test_misma_fecha_desempata_por_hora_y_none_al_final():
    sin_hora = concierto(date(2027, 1, 15), hora=None, ciudad="Aaa")
    tarde = concierto(date(2027, 1, 15), hora="21:00")
    pronto = concierto(date(2027, 1, 15), hora="18:30")
    assert proximos([sin_hora, tarde, pronto], HOY) == [pronto, tarde, sin_hora]


def test_lista_vacia_y_todos_pasados():
    assert proximos([], HOY) == []
    assert proximos([concierto(date(2025, 5, 1))], HOY) == []


# --- Carga ---

def escribir_json(tmp_path, conciertos):
    datos = dict(METADATOS, conciertos=conciertos)
    ruta = tmp_path / "datos.json"
    ruta.write_text(json.dumps(datos), encoding="utf-8")
    return ruta


REGISTRO = {
    "fecha": "2027-01-15",
    "hora": "21:00",
    "ciudad": "Barcelona",
    "recinto": "Sala Apolo",
    "url_entradas": "https://entradas.example/apolo",
    "fuente": "https://ejemplo.org/agenda",
    "comprobado_el": "2026-12-02",
}


def test_carga_json_de_ejemplo(tmp_path):
    metadatos, conciertos = cargar_conciertos(escribir_json(tmp_path, [REGISTRO]))
    assert metadatos["artista"] == "Itaca Band"
    assert "conciertos" not in metadatos
    assert conciertos == [
        Concierto(
            fecha=date(2027, 1, 15),
            ciudad="Barcelona",
            recinto="Sala Apolo",
            url_entradas="https://entradas.example/apolo",
            fuente="https://ejemplo.org/agenda",
            comprobado_el=date(2026, 12, 2),
            hora="21:00",
        )
    ]


def test_carga_campos_opcionales_ausentes(tmp_path):
    registro = {k: v for k, v in REGISTRO.items() if k not in ("hora", "url_entradas")}
    _, conciertos = cargar_conciertos(escribir_json(tmp_path, [registro]))
    assert conciertos[0].hora is None
    assert conciertos[0].url_entradas is None


@pytest.mark.parametrize("campo", ["fecha", "recinto", "ciudad", "fuente", "comprobado_el"])
def test_carga_falta_campo_obligatorio(tmp_path, campo):
    registro = {k: v for k, v in REGISTRO.items() if k != campo}
    with pytest.raises(ValueError, match=campo):
        cargar_conciertos(escribir_json(tmp_path, [registro]))


@pytest.mark.parametrize("fecha", ["15/01/2027", "2027-13-01", "mañana"])
def test_carga_fecha_no_iso(tmp_path, fecha):
    with pytest.raises(ValueError, match="fecha"):
        cargar_conciertos(escribir_json(tmp_path, [dict(REGISTRO, fecha=fecha)]))


def test_carga_hora_invalida(tmp_path):
    with pytest.raises(ValueError, match="hora"):
        cargar_conciertos(escribir_json(tmp_path, [dict(REGISTRO, hora="9pm")]))


def test_carga_sin_lista_de_conciertos(tmp_path):
    ruta = tmp_path / "datos.json"
    ruta.write_text(json.dumps(METADATOS), encoding="utf-8")
    with pytest.raises(ValueError, match="conciertos"):
        cargar_conciertos(ruta)


# --- Render ---

def test_fecha_en_espanol():
    assert fecha_en_espanol(date(2027, 1, 15)) == "vie 15 ene 2027"
    assert fecha_en_espanol(date(2027, 5, 1)) == "sáb 1 may 2027"


def test_render_escapa_texto():
    malo = concierto(date(2027, 1, 15), ciudad="<script>x</script>", recinto="<b>Sala</b>")
    html = generar_listado_html(METADATOS, [malo])
    assert "<script>" not in html
    assert "<b>" not in html
    assert "&lt;script&gt;" in html


def test_render_enlace_entradas_solo_si_https():
    con = concierto(date(2027, 1, 15), url="https://entradas.example/x")
    sin = concierto(date(2027, 1, 16))
    inseguro = concierto(date(2027, 1, 17), url="http://entradas.example/y")
    js = concierto(date(2027, 1, 18), url="javascript:alert(1)")
    html = generar_listado_html(METADATOS, [con, sin, inseguro, js])
    assert html.count("Entradas") == 1
    assert 'href="https://entradas.example/x"' in html
    assert 'rel="noopener noreferrer"' in html
    assert 'target="_blank"' in html
    assert "http://entradas.example/y" not in html
    assert "javascript:" not in html


def test_render_fuentes_actualizacion_y_data_fecha():
    html = generar_listado_html(METADATOS, [concierto(date(2027, 1, 15), hora="21:00")])
    assert 'href="https://ejemplo.org/agenda"' in html
    assert "Última actualización: 2026-12-02" in html
    assert '<li data-fecha="2027-01-15"' in html
    assert "vie 15 ene 2027" in html
    assert "21:00" in html


def test_render_lista_vacia_muestra_mensaje():
    html = generar_listado_html(METADATOS, [])
    assert "No hay conciertos anunciados" in html
    assert "<li data-fecha" not in html


# --- Datos reales ---

def test_datos_reales_cargan():
    # La lista puede estar vacía si no hay fechas anunciadas, pero el archivo debe existir y ser válido.
    assert DATOS_REALES.is_file(), f"Falta {DATOS_REALES}"
    metadatos, conciertos = cargar_conciertos(DATOS_REALES)
    assert metadatos.get("fuentes")
    assert metadatos.get("actualizado_el")
    for c in conciertos:
        assert c.fuente
        assert isinstance(c.comprobado_el, date)


# --- Validación de estructura ---

def escribir_crudo(tmp_path, datos):
    ruta = tmp_path / "crudo.json"
    ruta.write_text(json.dumps(datos), encoding="utf-8")
    return ruta


@pytest.mark.parametrize("datos", [[], "texto", 3, None])
def test_carga_nivel_superior_no_objeto(tmp_path, datos):
    with pytest.raises(ValueError, match="objeto"):
        cargar_conciertos(escribir_crudo(tmp_path, datos))


@pytest.mark.parametrize("elemento", ["texto", 3, None, ["2027-01-15"]])
def test_carga_concierto_no_objeto(tmp_path, elemento):
    with pytest.raises(ValueError, match="Concierto 1"):
        cargar_conciertos(escribir_json(tmp_path, [elemento]))


@pytest.mark.parametrize("fuentes", ["https://ejemplo.org", [1, 2], ["https://a.org", None], {"a": 1}])
def test_carga_fuentes_no_lista_de_cadenas(tmp_path, fuentes):
    datos = dict(METADATOS, fuentes=fuentes, conciertos=[REGISTRO])
    with pytest.raises(ValueError, match="fuentes"):
        cargar_conciertos(escribir_crudo(tmp_path, datos))


def test_carga_fecha_imposible(tmp_path):
    with pytest.raises(ValueError, match="fecha"):
        cargar_conciertos(escribir_json(tmp_path, [dict(REGISTRO, fecha="2027-02-30")]))


# --- Casos límite de ordenación y render ---

def test_misma_fecha_y_hora_desempata_por_ciudad():
    valencia = concierto(date(2027, 1, 15), hora="21:00", ciudad="Valencia")
    bilbao = concierto(date(2027, 1, 15), hora="21:00", ciudad="Bilbao")
    madrid = concierto(date(2027, 1, 15), hora="21:00", ciudad="Madrid")
    assert proximos([valencia, bilbao, madrid], HOY) == [bilbao, madrid, valencia]


def test_render_escapa_url_entradas_con_comillas_y_ampersand():
    url = 'https://entradas.example/x?a=1&b="2"'
    html = generar_listado_html(METADATOS, [concierto(date(2027, 1, 15), url=url)])
    assert 'href="https://entradas.example/x?a=1&amp;b=&quot;2&quot;"' in html
    assert 'b="2"' not in html
    assert '<a class="entradas" href=' in html


def test_render_fuentes_no_https_no_salen_en_el_pie():
    metadatos = dict(METADATOS, fuentes=["https://buena.org/agenda", "http://insegura.org", "javascript:alert(1)"])
    html = generar_listado_html(metadatos, [])
    assert 'href="https://buena.org/agenda"' in html
    assert "insegura.org" not in html
    assert "javascript:" not in html


def test_render_sin_fuentes_https_no_pinta_linea_de_fuentes():
    html = generar_listado_html(dict(METADATOS, fuentes=["http://insegura.org"]), [])
    assert "Fuentes:" not in html
    assert "Última actualización" in html
