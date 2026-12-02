"""Comprobaciones básicas del esqueleto del proyecto: portada, CSS y configuración npm."""
import json
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
INDEX = RAIZ / "web" / "index.html"
CSS = RAIZ / "web" / "src" / "estilos.css"


def test_version_semver():
    assert re.fullmatch(r"\d+\.\d+\.\d+", (RAIZ / "VERSION").read_text().strip())


def test_web_tiene_portada():
    assert INDEX.is_file()


def test_portada_sin_marcador_ni_script_inline():
    html = INDEX.read_text(encoding="utf-8")
    assert "<!-- CONCIERTOS -->" not in html
    assert "<style" not in html
    scripts = re.findall(r"<script\b([^>]*)>(.*?)</script>", html, flags=re.S)
    assert scripts, "la portada debe cargar el módulo principal"
    for atributos, cuerpo in scripts:
        assert "src=" in atributos and cuerpo.strip() == "", "no se admite <script> inline"
    assert '<script type="module" src="/src/main.js"></script>' in html


def test_portada_accesible_y_movil():
    html = INDEX.read_text(encoding="utf-8")
    assert '<html lang="es">' in html
    assert 'name="viewport"' in html
    assert "<noscript>" in html
    assert re.search(r'<[^>]+id="listado"[^>]*aria-live="polite"[^>]*aria-busy="true"', html)
    assert "Próximos conciertos de Itaca Band" in html


def test_css_conserva_reglas_clave():
    css = CSS.read_text(encoding="utf-8")
    # .concierto usa display:flex, que pisaría el atributo hidden
    assert "[hidden] { display: none !important; }" in css
    assert "color-scheme: light dark" in css
    assert "min-height: 44px" in css


def test_css_objetivos_tactiles_de_44px():
    css = CSS.read_text(encoding="utf-8")
    for selector in (".entradas", ".fuentes a", ".reintentar"):
        bloque = re.search(re.escape(selector) + r"\s*\{([^}]*)\}", css)
        assert bloque, f"falta la regla {selector}"
        assert "min-height: 44px" in bloque.group(1), f"{selector} debe medir al menos 44px"


def test_main_importa_estilos():
    assert 'import "./estilos.css";' in (RAIZ / "web" / "src" / "main.js").read_text(encoding="utf-8")


def test_package_json_sin_dependencias_de_produccion_y_versiones_exactas():
    paquete = json.loads((RAIZ / "package.json").read_text(encoding="utf-8"))
    assert paquete.get("private") is True
    assert not paquete.get("dependencies")
    dev = paquete["devDependencies"]
    assert {"vite", "vitest", "happy-dom", "wrangler"} <= dev.keys()
    for nombre, version in dev.items():
        assert re.fullmatch(r"\d+\.\d+\.\d+", version), f"{nombre} debe ir con versión exacta: {version}"
    assert (RAIZ / "package-lock.json").is_file()


def test_no_queda_el_generador_python():
    assert not (RAIZ / "scripts" / "construir.py").exists()
