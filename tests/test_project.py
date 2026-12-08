"""Basic checks of the project skeleton: home page, CSS, scripts, npm config and i18n catalogs."""
import json
import math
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
    assert scripts, "the home page must load the main module"
    for attributes, body in scripts:
        assert "src=" in attributes and body.strip() == "", "inline <script> is not allowed"
    assert '<script type="module" src="/src/main.js"></script>' in html


def test_index_accessible_and_mobile():
    html = INDEX.read_text(encoding="utf-8")
    assert '<html lang="es">' in html
    assert 'name="viewport"' in html
    assert "<noscript>" in html
    listing = re.search(r'<[^>]+id="listing"[^>]*>', html)
    assert listing, "missing the #listing container"
    assert "aria-live" not in listing.group(0), "#listing would read the whole list on every repaint"
    for attribute in ('aria-busy="true"', 'tabindex="-1"'):
        assert attribute in listing.group(0), f"#listing must have {attribute}"
    # Static fallback text in Spanish (the default language) before JS translates it
    assert "Pr\u00f3ximos conciertos" in html
    assert "itaca" not in html.lower()


def test_index_has_accessible_language_selector():
    html = INDEX.read_text(encoding="utf-8")
    group = re.search(r'<div\b[^>]*id="lang-switch"[^>]*role="group"[^>]*aria-label="[^"]+"[^>]*>(.*?)</div>', html, flags=re.S)
    assert group, "missing the segmented language group"
    buttons = re.findall(r'<button\b[^>]*data-lang="(\w+)"[^>]*aria-pressed="(true|false)"', group.group(1))
    assert buttons == [("es", "true"), ("en", "false")]
    assert 'aria-label="EN (English)"' in group.group(1)
    assert 'data-i18n="heading"' in html and 'data-i18n="pageTitle"' in html


def test_locales_have_same_keys():
    locales = ROOT / "web" / "src" / "locales"
    es = json.loads((locales / "es.json").read_text(encoding="utf-8"))
    en = json.loads((locales / "en.json").read_text(encoding="utf-8"))
    assert es.keys() == en.keys()
    assert all(isinstance(v, str) and v for v in (*es.values(), *en.values()))

# --- Design tokens (BOLO-92): the :root block is generated from tokens/*.tokens.json ---

TOKENS = ROOT / "tokens"


def oklch_to_hex(value):
    """'oklch(L C h)' -> '#rrggbb' (OKLab -> linear sRGB -> gamma)."""
    m = re.fullmatch(r"oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)", value)
    assert m, f"expected an opaque oklch color: {value!r}"
    lum, chroma, hue = (float(x) for x in m.groups())
    a, b = chroma * math.cos(math.radians(hue)), chroma * math.sin(math.radians(hue))
    l_, m_, s_ = ((lum + k1 * a + k2 * b) ** 3 for k1, k2 in ((0.3963377774, 0.2158037573), (-0.1055613458, -0.0638541728), (-0.0894841775, -1.291485548)))
    lin = (4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
           -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
           -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_)
    gamma = [12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055 for c in lin]
    return "#" + "".join(f"{round(min(1, max(0, c)) * 255):02x}" for c in gamma)


def token_css():
    """CSS with a :root block and a dark @media block holding the color tokens as hex (what the old styles.css had)."""
    colors = json.loads((TOKENS / "color.tokens.json").read_text(encoding="utf-8"))["color"]

    def resolve(name, mode):
        token = colors[name]
        value = token["$extensions"]["mode"]["dark"] if mode == "dark" and "$extensions" in token else token["$value"]
        alias = re.fullmatch(r"\{color\.([\w-]+)\}", value)
        return resolve(alias.group(1), mode) if alias else oklch_to_hex(value)

    light = " ".join(f"--{n}: {resolve(n, 'light')};" for n in colors)
    dark = " ".join(f"--{n}: {resolve(n, 'dark')};" for n in colors)
    return f":root {{ color-scheme: light dark; {light} }}\n{DARK_MEDIA} {{ :root {{ {dark} }} }}\n"


def test_tokens_generate_original_theme_colors():
    css = token_css()
    assert "--accent: #b93c0a;" in css and "--bg: #faf7f2;" in css
    assert css.split(DARK_MEDIA)[1].count("--accent: #ff9a52;") == 1


def test_css_keeps_key_rules():
    css = token_css() + CSS.read_text(encoding="utf-8")
    # .concert uses display:flex, which would override the hidden attribute
    assert "[hidden] { display: none !important; }" in css
    assert "color-scheme: light dark" in css
    assert "min-height: 44px" in css


def css_block(css, selector):
    """Body of the first top-level `selector { ... }` rule (no nested braces)."""
    match = re.search(r"(?:^|[}\s])" + re.escape(selector) + r"\s*\{([^}]*)\}", css)
    return match.group(1) if match else None


def test_css_touch_targets_44px():
    css = CSS.read_text(encoding="utf-8")
    for selector in (".tickets", ".sources a", ".retry"):
        block = css_block(css, selector)
        assert block is not None, f"missing rule {selector}"
        assert "min-height: 44px" in block, f"{selector} must be at least 44px"


def test_main_imports_styles():
    assert 'import "./styles.css";' in (ROOT / "web" / "src" / "main.js").read_text(encoding="utf-8")


# --- Accent color contrast (WCAG) ---

def split_dark_media(css):
    """Returns (css without the dark block, content of the dark @media block)."""
    start = css.find(DARK_MEDIA)
    assert start != -1, "missing the @media (prefers-color-scheme: dark) block"
    open_brace = css.index("{", start)
    depth = 0
    for i in range(open_brace, len(css)):
        if css[i] == "{":
            depth += 1
        elif css[i] == "}":
            depth -= 1
            if depth == 0:
                return css[:start] + css[i + 1:], css[open_brace + 1:i]
    raise AssertionError("unclosed dark @media block")


def declaration(block, prop):
    match = re.search(r"(?:^|[;{\s])" + re.escape(prop) + r"\s*:\s*([^;}]+)", block or "")
    return match.group(1).strip() if match else None


def hex_to_rgb(value):
    match = re.fullmatch(r"#([0-9a-fA-F]{6})", value)
    assert match, f"expected a #rrggbb color: {value!r}"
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


def accent_and_background(css, body_css=None):
    accent = declaration(css_block(css, ":root"), "--accent")
    body = css_block(body_css or css, "body")
    background = declaration(body, "background") or declaration(body, "background-color")
    # The body background may point to a token (var(--bg)) defined in :root
    token = re.fullmatch(r"var\((--[\w-]+)\)", background or "")
    if token:
        background = declaration(css_block(css, ":root"), token.group(1))
    return accent, background


def test_accent_contrast_light_mode():
    light, _ = split_dark_media(token_css() + CSS.read_text(encoding="utf-8"))
    accent, background = accent_and_background(light)
    assert accent, "missing --accent in :root"
    # With no explicit background, the browser uses white in light mode
    ratio = contrast(accent, background or "#ffffff")
    assert ratio >= 4.5, f"light accent contrast {ratio:.2f} < 4.5"


def test_accent_contrast_dark_mode():
    light, dark = split_dark_media(token_css() + CSS.read_text(encoding="utf-8"))
    accent, background = accent_and_background(dark, light)
    assert accent, "dark mode must set its own --accent"
    assert background, "dark mode must set the body background"
    ratio = contrast(accent, background)
    assert ratio >= 4.5, f"dark accent contrast {ratio:.2f} < 4.5"


def test_sources_footer_without_opacity():
    block = css_block(CSS.read_text(encoding="utf-8"), ".sources")
    assert block is not None, "missing rule .sources"
    assert "opacity" not in block


# --- Publishing scripts ---

def test_publish_script_is_executable_and_complete():
    assert os.access(PUBLISH, os.X_OK)
    script = PUBLISH.read_text(encoding="utf-8")
    for step in ("python3 -m pytest -q", "npm test", "npm run build", "wrangler deploy"):
        assert step in script, f"publish.sh must run {step}"


def test_publicar_alias_delegates_to_publish():
    # The agentes-lab dispatcher still calls scripts/publicar.sh
    assert os.access(PUBLISH_ALIAS, os.X_OK)
    alias = PUBLISH_ALIAS.read_text(encoding="utf-8")
    assert alias.startswith("#!/bin/zsh")
    assert 'exec "$(dirname "$0")/publish.sh" "$@"' in alias


# --- Old Spanish paths ---

@pytest.mark.parametrize("old", [
    "data/conciertos-itaca-band.json",
    "data/concerts-itaca-band.json",
    "worker/conciertos.js",
    "src/conciertos.py",
    "tests/test_conciertos.py",
    "tests/test_proyecto.py",
    "web/src/estilos.css",
    "web/src/formato.js",
    "web/src/mensajes.js",
    "web/src/vista.js",
    "web/src/messages.js",
    "tests-js/messages.test.js",
    "tests-js/conciertos.test.js",
    "tests-js/formato.test.js",
    "tests-js/mensajes.test.js",
    "tests-js/vista.test.js",
])
def test_old_spanish_paths_are_gone(old):
    assert not (ROOT / old).exists()


def test_no_spanish_data_files():
    assert not list((ROOT / "data").glob("conciertos-*.json"))
    assert not list((ROOT / "data").glob("concerts-*.json"))


def test_multi_band_data_layout():
    assert (ROOT / "data" / "styles.json").is_file()
    assert (ROOT / "data" / "bands" / "itaca-band.json").is_file()


def test_package_json_exact_versions_and_only_i18next_and_web_vitals_at_runtime():
    package = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    assert package.get("private") is True
    assert set(package.get("dependencies", {})) == {"i18next", "web-vitals"}  # web-vitals: RUM con consentimiento (BOLO-97)
    dev = package["devDependencies"]
    assert {"vite", "vitest", "happy-dom", "wrangler"} <= dev.keys()
    for name, version in {**package["dependencies"], **dev}.items():
        assert re.fullmatch(r"\d+\.\d+\.\d+", version), f"{name} must have an exact version: {version}"
    assert (ROOT / "package-lock.json").is_file()


def test_python_generator_is_gone():
    assert not (ROOT / "scripts" / "construir.py").exists()


# --- Band onboarding flow (BOLO-32) ---

ONBOARDING_DOCS = [
    ROOT / ".claude" / "agents" / "investigador.md",
    ROOT / "scripts" / "prompt-agente.md",
    ROOT / "data" / "README.md",
]
TEMPLATE = ROOT / "docs" / "plantilla-alta-grupo.md"
ONBOARDING_TERMS = ("slug", "styles.json", "2 fuentes", "hom\u00f3nimo")


@pytest.mark.parametrize("path", ONBOARDING_DOCS, ids=lambda p: p.name)
def test_onboarding_docs_mention_key_rules(path):
    text = path.read_text(encoding="utf-8").lower()
    for term in ONBOARDING_TERMS:
        assert term in text, f"{path.name} must mention {term!r}"


def test_onboarding_template_exists_and_is_linked():
    text = TEMPLATE.read_text(encoding="utf-8").lower()
    for term in (*ONBOARDING_TERMS, "estilo principal", "criterio de aceptaci\u00f3n"):
        assert term in text, f"the template must mention {term!r}"
    assert "docs/plantilla-alta-grupo.md" in (ROOT / "CLAUDE.md").read_text(encoding="utf-8")
    assert "plantilla-alta-grupo.md" in (ROOT / "data" / "README.md").read_text(encoding="utf-8")


def test_agent_prompt_is_still_formattable():
    prompt = (ROOT / "scripts" / "prompt-agente.md").read_text(encoding="utf-8")
    values = {k: "x" for k in ("clave", "tipo", "resumen", "descripcion", "comentarios", "resultado")}
    rendered = prompt.format(**values)
    assert '{"resultado": "ok"' in rendered


# --- Documentation stays in sync with the multi-band model ---

def test_docs_describe_the_multi_band_api_and_routes():
    readme = (ROOT / "README.md").read_text(encoding="utf-8")
    claude = (ROOT / "CLAUDE.md").read_text(encoding="utf-8")
    for route in ("/api/concerts", "/api/bands", "/api/bands/:slug/related", "/api/styles", "/sitemap.xml", "/styles/:slug"):
        assert route in readme, f"README.md does not mention {route}"
    for route in ("/api/bands", "/api/styles", "/api/bands/:slug/related"):
        assert route in claude, f"CLAUDE.md does not mention {route}"
    assert "plantilla-alta-grupo.md" in readme


def test_data_readme_documents_every_band_field():
    text = (ROOT / "data" / "README.md").read_text(encoding="utf-8")
    for field in ("styles.json", "bands/<slug>.json", "confirmed_by", "price", "status", "checked_on"):
        assert field in text, f"data/README.md does not mention {field}"
