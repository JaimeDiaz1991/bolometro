"""Comprobaciones básicas del esqueleto del proyecto."""
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent


def test_version_semver():
    assert re.fullmatch(r"\d+\.\d+\.\d+", (RAIZ / "VERSION").read_text().strip())


def test_web_tiene_portada():
    assert (RAIZ / "web" / "index.html").is_file()
