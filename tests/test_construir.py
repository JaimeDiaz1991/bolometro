"""Tests del generador scripts/construir.py."""
import json
import shutil
import subprocess
import sys
from datetime import date, timedelta
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
SCRIPT = RAIZ / "scripts" / "construir.py"


def datos_de_ejemplo(ruta):
    manana = date.today() + timedelta(days=1)
    datos = {
        "artista": "Itaca Band",
        "actualizado_el": "2026-12-02",
        "fuentes": ["https://ejemplo.org/agenda"],
        "conciertos": [
            {
                "fecha": manana.isoformat(),
                "hora": "21:00",
                "ciudad": "Ciudad Futura",
                "recinto": "Sala Mañana",
                "url_entradas": None,
                "fuente": "https://ejemplo.org/agenda",
                "comprobado_el": "2026-12-02",
            },
            {
                "fecha": "2020-01-01",
                "hora": None,
                "ciudad": "Ciudad Pasada",
                "recinto": "Sala Vieja",
                "url_entradas": None,
                "fuente": "https://ejemplo.org/agenda",
                "comprobado_el": "2026-12-02",
            },
        ],
    }
    ruta.write_text(json.dumps(datos), encoding="utf-8")


def ejecutar(dist, datos=None):
    args = [sys.executable, str(SCRIPT), str(dist)]
    if datos is not None:
        args += ["--datos", str(datos)]
    return subprocess.run(args, cwd=RAIZ, capture_output=True, text=True)


def test_web_tiene_marcador():
    assert "<!-- CONCIERTOS -->" in (RAIZ / "web" / "index.html").read_text(encoding="utf-8")


def test_construir_inserta_listado(tmp_path):
    dist = tmp_path / "dist"
    shutil.copytree(RAIZ / "web", dist)
    datos = tmp_path / "datos.json"
    datos_de_ejemplo(datos)

    resultado = ejecutar(dist, datos)
    assert resultado.returncode == 0, resultado.stderr

    html = (dist / "index.html").read_text(encoding="utf-8")
    assert "<!-- CONCIERTOS -->" not in html
    assert "Ciudad Futura" in html
    assert "Ciudad Pasada" not in html
    assert "Última actualización: 2026-12-02" in html


def test_construir_falla_sin_marcador(tmp_path):
    dist = tmp_path / "dist"
    dist.mkdir()
    (dist / "index.html").write_text("<html><body></body></html>", encoding="utf-8")
    datos = tmp_path / "datos.json"
    datos_de_ejemplo(datos)
    assert ejecutar(dist, datos).returncode != 0


def test_construir_falla_sin_json(tmp_path):
    dist = tmp_path / "dist"
    shutil.copytree(RAIZ / "web", dist)
    assert ejecutar(dist, tmp_path / "no-existe.json").returncode != 0


def test_css_hidden_gana_a_display_flex():
    # .concierto usa display:flex, que pisaría el atributo hidden puesto desde JS.
    css = (RAIZ / "web" / "index.html").read_text(encoding="utf-8")
    assert "[hidden] { display: none !important; }" in css
