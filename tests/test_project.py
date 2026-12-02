"""Comprobaciones básicas del esqueleto del proyecto: portada, CSS, scripts y configuración npm."""
import json
import os
import re
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
INDEX = ROOT / "web" / "index.html"
CSS = ROOT / "web" / "src" / "styles.css"
PUBLISH = ROOT / "scripts" / "publish.sh"
PUBLISH_ALIAS = ROOT / "scripts" / "publicar.sh"

DARK_MEDIA = "@media (prefers-color-scheme: dark)"


def test_version_semver():
    assert re.fullmatch(r"\d+\.\d+\.\d+", (ROOT / "VERSION").read_text().strip())


def test_web_has_index():
    assert INDEX.is_file()


def test_index_without_marker_or_inline_script():
    html = INDEX.read_text(encoding="utf-8")
    assert "<!-- CONCIERTOS -->" not in html
    assert "<style" not in html
    scripts = re.findall(r"<script\b([^>]*)>(.*?)</script>", html, flags=re.S)
    assert scripts, "la portada debe cargar el módulo principal"
    for attributes, body in scripts:
        assert "src=" in attributes and body.strip() == "", "no se admite <script> inline"
    assert '<script type="module" src="/src/main.js"></script>' in html


def test_index_accessible_and_mobile():
    html = INDEX.read_text(encoding="utf-8")
    assert '<html lang="es">' in html
    assert 'name="viewport"' in html
    assert "<noscript>" in html
    listing = re.search(r'<[^>]+id="listing"[^>]*>', html)
    assert listing, "falta el contenedor #listing"
    for attribute in ('aria-live="polite"', 'aria-busy="true"', 'tabindex="-1"'):
        assert attribute in listing.group(0), f"#listing debe llevar {attribute}"
    assert "Próximos conciertos de Itaca Band" in html


def test_css_keeps_key_rules():
    css = CSS.read_text(encoding="utf-8")
    # .concert usa display:flex, que pisaría el atributo hidden
    assert "[hidden] { display: none !important; }" in css
    assert "color-scheme: light dark" in css
    assert "min-height: 44px" in css


def css_block(css, selector):
    """Cuerpo de la primera regla `selector { ... }` de nivel superior (sin llaves anidadas)."""
    match = re.search(r"(?:^|[}\s])" + re.escape(selector) + r"\s*\{([^}]*)\}", css)
    return match.group(1) if match else None


def test_css_touch_targets_44px():
    css = CSS.read_text(encoding="utf-8")
    for selector in (".tickets", ".sources a", ".retry"):
        block = css_block(css, selector)
        assert block is not None, f"falta la regla {selector}"
        assert "min-height: 44px" in block, f"{selector} debe medir al menos 44px"


def test_main_imports_styles():
    assert 'import "./styles.css";' in (ROOT / "web" / "src" / "main.js").read_text(encoding="utf-8")


# --- Contraste del color de acento (WCAG) ---

def split_dark_media(css):
    """Devuelve (css sin el bloque oscuro, contenido del bloque @media oscuro)."""
    start = css.find(DARK_MEDIA)
    assert start != -1, "falta el bloque @media (prefers-color-scheme: dark)"
    open_brace = css.index("{", start)
    depth = 0
    for i in range(open_brace, len(css)):
        if css[i] == "{":
            depth += 1
        elif css[i] == "}":
            depth -= 1
            if depth == 0:
                return css[:start] + css[i + 1:], css[open_brace + 1:i]
    raise AssertionError("bloque @media oscuro sin cerrar")


def declaration(block, prop):
    match = re.search(r"(?:^|[;{\s])" + re.escape(prop) + r"\s*:\s*([^;}]+)", block or "")
    return match.group(1).strip() if match else None


def hex_to_rgb(value):
    match = re.fullmatch(r"#([0-9a-fA-F]{6})", value)
    assert match, f"se esperaba un color #rrggbb: {value!r}"
    return tuple(int(match.group(1)[i:i + 2], 16) for i in (0, 2, 4))


def luminance(rgb):
    def channel(c):
        c = c / 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (channel(c) for c in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a, b):
    la, lb = sorted((luminance(hex_to_rgb(a)), luminance(hex_to_rgb(b))), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def accent_and_background(css):
    accent = declaration(css_block(css, ":root"), "--accent")
    body = css_block(css, "body")
    background = declaration(body, "background") or declaration(body, "background-color")
    return accent, background


def test_accent_contrast_light_mode():
    light, _ = split_dark_media(CSS.read_text(encoding="utf-8"))
    accent, background = accent_and_background(light)
    assert accent, "falta --accent en :root"
    # Sin fondo explícito, el navegador usa blanco en modo claro
    ratio = contrast(accent, background or "#ffffff")
    assert ratio >= 4.5, f"contraste del acento en claro {ratio:.2f} < 4.5"


def test_accent_contrast_dark_mode():
    _, dark = split_dark_media(CSS.read_text(encoding="utf-8"))
    accent, background = accent_and_background(dark)
    assert accent, "el modo oscuro debe fijar su --accent"
    assert background, "el modo oscuro debe fijar el fondo del body"
    ratio = contrast(accent, background)
    assert ratio >= 4.5, f"contraste del acento en oscuro {ratio:.2f} < 4.5"


def test_sources_footer_without_opacity():
    block = css_block(CSS.read_text(encoding="utf-8"), ".sources")
    assert block is not None, "falta la regla .sources"
    assert "opacity" not in block


# --- Scripts de publicación ---

def test_publish_script_is_executable_and_complete():
    assert os.access(PUBLISH, os.X_OK)
    script = PUBLISH.read_text(encoding="utf-8")
    for step in ("python3 -m pytest -q", "npm test", "npm run build", "wrangler deploy"):
        assert step in script, f"publish.sh debe ejecutar {step}"


def test_publicar_alias_delegates_to_publish():
    # El despachador de agentes-lab sigue llamando a scripts/publicar.sh
    assert os.access(PUBLISH_ALIAS, os.X_OK)
    alias = PUBLISH_ALIAS.read_text(encoding="utf-8")
    assert alias.startswith("#!/bin/zsh")
    assert 'exec "$(dirname "$0")/publish.sh" "$@"' in alias


# --- Rutas antiguas en español ---

@pytest.mark.parametrize("old", [
    "data/conciertos-itaca-band.json",
    "worker/conciertos.js",
    "src/conciertos.py",
    "tests/test_conciertos.py",
    "tests/test_proyecto.py",
    "web/src/estilos.css",
    "web/src/formato.js",
    "web/src/mensajes.js",
    "web/src/vista.js",
    "tests-js/conciertos.test.js",
    "tests-js/formato.test.js",
    "tests-js/mensajes.test.js",
    "tests-js/vista.test.js",
])
def test_old_spanish_paths_are_gone(old):
    assert not (ROOT / old).exists()


def test_no_spanish_data_files():
    assert not list((ROOT / "data").glob("conciertos-*.json"))


def test_package_json_without_runtime_dependencies_and_exact_versions():
    package = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    assert package.get("private") is True
    assert not package.get("dependencies")
    dev = package["devDependencies"]
    assert {"vite", "vitest", "happy-dom", "wrangler"} <= dev.keys()
    for name, version in dev.items():
        assert re.fullmatch(r"\d+\.\d+\.\d+", version), f"{name} debe ir con versión exacta: {version}"
    assert (ROOT / "package-lock.json").is_file()


def test_python_generator_is_gone():
    assert not (ROOT / "scripts" / "construir.py").exists()
