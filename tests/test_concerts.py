"""Tests del modelo y la validación de los datos de conciertos (data/*.json)."""
import json
from datetime import date
from pathlib import Path

import pytest

from src.conciertos import Concierto, cargar_conciertos

RAIZ = Path(__file__).resolve().parent.parent
ARCHIVOS_DE_DATOS = sorted((RAIZ / "data").glob("*.json"))

METADATOS = {
    "artista": "Itaca Band",
    "actualizado_el": "2026-12-02",
    "fuentes": ["https://ejemplo.org/agenda"],
}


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


# --- Datos reales ---

def test_hay_datos_reales():
    assert ARCHIVOS_DE_DATOS, "data/ debe tener al menos un JSON de conciertos"


@pytest.mark.parametrize("ruta", ARCHIVOS_DE_DATOS, ids=lambda r: r.name)
def test_datos_reales_cargan(ruta):
    # La lista puede estar vacía si no hay fechas anunciadas, pero el archivo debe ser válido.
    metadatos, conciertos = cargar_conciertos(ruta)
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


# --- URLs https obligatorias ---

@pytest.mark.parametrize("url", ["http://entradas.example/x", "javascript:alert(1)", "ftp://x.org", 3])
def test_carga_url_entradas_no_https(tmp_path, url):
    with pytest.raises(ValueError, match="url_entradas"):
        cargar_conciertos(escribir_json(tmp_path, [dict(REGISTRO, url_entradas=url)]))


@pytest.mark.parametrize("url", [None, ""])
def test_carga_url_entradas_vacia_es_none(tmp_path, url):
    _, conciertos = cargar_conciertos(escribir_json(tmp_path, [dict(REGISTRO, url_entradas=url)]))
    assert conciertos[0].url_entradas is None


@pytest.mark.parametrize("url", ["http://ejemplo.org/agenda", "javascript:alert(1)", 3])
def test_carga_fuente_no_https(tmp_path, url):
    with pytest.raises(ValueError, match="fuente"):
        cargar_conciertos(escribir_json(tmp_path, [dict(REGISTRO, fuente=url)]))


@pytest.mark.parametrize("fuentes", [["http://insegura.org"], ["https://a.org", "javascript:alert(1)"]])
def test_carga_fuentes_globales_no_https(tmp_path, fuentes):
    datos = dict(METADATOS, fuentes=fuentes, conciertos=[REGISTRO])
    with pytest.raises(ValueError, match="fuentes"):
        cargar_conciertos(escribir_crudo(tmp_path, datos))


@pytest.mark.parametrize("campo,valor", [("ciudad", 3), ("recinto", ["Sala"])])
def test_carga_texto_no_cadena(tmp_path, campo, valor):
    with pytest.raises(ValueError, match=campo):
        cargar_conciertos(escribir_json(tmp_path, [dict(REGISTRO, **{campo: valor})]))
